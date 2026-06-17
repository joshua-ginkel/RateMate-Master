""" import os
import sys
import logging
import asyncio
import re
import chainlit as cl
# Widgets für URL und Freitext importieren
from chainlit.input_widget import TextInput, Tags
from crewai import Crew
from streamlit import text_area

# --- ERZWINGE ABSOLUTEN PROJEKT-ROOT-PFAD ---
PROJEKT_ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(PROJEKT_ROOT, "src"))

from crew import RateMate
from pages import page_1, page_2, page_3, page_4, page_5

# --- LIVE-LOGGING HANDLER FÜR CREWAI ---
class ChainlitLogHandler(logging.Handler):
    def __init__(self, cl_step):
        super().__init__()
        self.cl_step = cl_step
        self.ansi_escape = re.compile(r'\x1B(?:[@-Z\\-_]|\[[0-9?]*[ -/]*[@-~])')

    def emit(self, record):
        try:
            msg = self.format(record)
            clean_msg = self.ansi_escape.sub('', msg)
            cl.run_sync(self.cl_step.stream_token(clean_msg + "\n"))
        except Exception:
            self.handleError(record)

# --- DER ZENTRALE RENDERER ---
async def render_wizard_page():
    page = cl.user_session.get("wizard_page", 1)
    
    if page == 1: content, actions = page_1.get_ui()
    elif page == 2: content, actions = page_2.get_ui()
    elif page == 3: content, actions = page_3.get_ui()
    elif page == 4: content, actions = page_4.get_ui()
    elif page == 5: content, actions = page_5.get_ui()
    else: content, actions = ("Fehler: Seite nicht gefunden.", [])

    old_msg = cl.user_session.get("wizard_message")
    if old_msg:
        try: await old_msg.remove()
        except Exception: pass
            
    new_msg = cl.Message(content=content, actions=actions)
    await new_msg.send()
    cl.user_session.set("wizard_message", new_msg)


# --- CALLBACKS ---
@cl.action_callback("wizard_next")
async def on_next(action: cl.Action):
    page = cl.user_session.get("wizard_page", 1)
    sub_step = cl.user_session.get("wizard_sub_step", 1)
    if page and sub_step:
        if page == 1:
            if sub_step < 3: cl.user_session.set("wizard_sub_step", sub_step + 1)
            else: cl.user_session.set("wizard_page", 2)
        elif page < 5: cl.user_session.set("wizard_page", page + 1)
        await render_wizard_page()

@cl.action_callback("wizard_back")
async def on_back(action: cl.Action):
    page = cl.user_session.get("wizard_page", 1)
    sub_step = cl.user_session.get("wizard_sub_step", 1)
    if page and sub_step:
        if page == 1:
            if sub_step > 1: cl.user_session.set("wizard_sub_step", sub_step - 1)
        elif page == 2:
            cl.user_session.set("wizard_page", 1)
            cl.user_session.set("wizard_sub_step", 3)
        else: cl.user_session.set("wizard_page", page - 1)
        await render_wizard_page()

@cl.action_callback("load_repo_from_settings")
async def on_load_repo(action: cl.Action):
    chat_settings = cl.user_session.get("chat_settings", {})
    url_input = str(chat_settings.get("git_repository_url", "")).strip() # type: ignore
    if not url_input:
        await cl.Message(content="⚠️ **Eingabe fehlt:** Bitte trage zuerst eine gültige Git-URL ein!").send()
        return
    if url_input.startswith(("http://", "https://", "git@")):
        await page_1.clone_repository(url_input)
    else:
        await cl.Message(content="⚠️ Das ist keine gültige Git-URL.").send()
    await render_wizard_page()

@cl.action_callback("toggle_agent_selection")
async def on_toggle_agent_selection(action: cl.Action):
    payload = action.payload or {}
    idx = int(payload.get("idx", 0))
    raw_agents = cl.user_session.get("simulated_agents")
    simulated_agents: list[int] = raw_agents if isinstance(raw_agents, list) else []
    if idx in simulated_agents: simulated_agents.remove(idx)
    else: simulated_agents.append(idx)
    cl.user_session.set("simulated_agents", simulated_agents)
    await render_wizard_page()


# --- SIMULATION MIT ERGEBNIS-DOWNLOAD & USER-BEDENKEN ---
@cl.action_callback("run_simulation")
async def on_run_simulation(action: cl.Action):
    meine_crew: Crew | None = cl.user_session.get("meine_crew")
    if not meine_crew: return

    cl.user_session.set("wizard_sub_step", 3)
    await render_wizard_page()

    standard_lokal_pfad = os.path.join(PROJEKT_ROOT, "src")
    absoluter_repo_pfad = cl.user_session.get("repo_path", standard_lokal_pfad)
    
    # 1. Eigene Bedenken aus der TAGS-Liste auslesen
    chat_settings = cl.user_session.get("chat_settings", {})
    concerns_list = chat_settings.get("custom_concerns", []) # type: ignore # Kommt als Liste von Strings
    
    # Liste in formatierten Text für die Crew umwandeln
    custom_concerns = "\n".join([f"- {c}" for c in concerns_list]) if concerns_list else ""

    topic_context = "Architektur-Bedenken Evaluation"
    if custom_concerns:
        topic_context += f"\n\nVom Nutzer manuell hinzugefügte spezifische Bedenken:\n{custom_concerns}"

    raw_agents = cl.user_session.get("simulated_agents")
    simulated_agents: list[int] = raw_agents if isinstance(raw_agents, list) else []
    results: dict[int, str] = {}

    async with cl.Step(name="🤖 Simulation läuft...") as step:
        inputs = {"topic": topic_context, "repo_path": absoluter_repo_pfad, "current_year": "2026"}
        
        crewai_logger = logging.getLogger("crewai")
        root_logger = logging.getLogger()
        log_handler = ChainlitLogHandler(step)
        log_handler.setFormatter(logging.Formatter('%(message)s'))
        log_handler.setLevel(logging.INFO)
        
        crewai_logger.addHandler(log_handler)
        root_logger.addHandler(log_handler)
        altes_root_level = root_logger.level
        if root_logger.level > logging.INFO: root_logger.setLevel(logging.INFO)

        try:
            for i, agent in enumerate(meine_crew.agents):
                if i in simulated_agents:
                    zugehoerige_tasks = [t for t in meine_crew.tasks if t.agent and t.agent.role == agent.role]
                    if zugehoerige_tasks:
                        isolierte_crew = Crew(agents=[agent], tasks=zugehoerige_tasks, verbose=True)
                        loop = asyncio.get_running_loop()
                        crew_output = await loop.run_in_executor(None, lambda: isolierte_crew.kickoff(inputs=inputs))
                        results[i] = str(crew_output)
        except Exception as e:
            step.output = f"❌ Abbruch: {e}"
        finally:
            crewai_logger.removeHandler(log_handler)
            root_logger.removeHandler(log_handler)
            root_logger.setLevel(altes_root_level)

        cl.user_session.set("stakeholder_results", results)
        step.output = "✅ Simulation abgeschlossen!"

    # 2. Ergebnis-Dokument (Markdown) bauen
    report_md = "# 📊 Architektur-Evaluations-Report\n\n"
    if custom_concerns:
        report_md += f"### ✍️ Mitberücksichtigte eigene Bedenken:\n```\n{custom_concerns}\n```\n\n---\n\n"
    
    for idx, output in results.items():
        agent_role = meine_crew.agents[idx].role
        report_md += f"## 🤖 Stakeholder: {agent_role}\n\n{output}\n\n---\n\n"

    # 3. Datei für den Download erzeugen
    download_file = cl.File(
        name="architektur_analyse_report.md",
        content=report_md.encode("utf-8"),
        mime="text/markdown"
    )

    # 4. Als finale Chat-Nachricht inklusive Download-Button ausgeben
    await cl.Message(
        content=report_md,
        elements=[download_file]
    ).send()

    # Wizard-UI final aktualisieren (Wechselt auf Schritt 3 Sicht)
    await render_wizard_page()


@cl.action_callback("wizard_finish")
async def on_finish(action: cl.Action):
    msg = cl.user_session.get("wizard_message")
    if msg:
        try: await msg.remove()
        except Exception: pass
    await cl.Message(content="🎉 **Setup erfolgreich beendet!**").send()


# --- INITIALISIERUNG MIT TEXTAREA ---
@cl.on_chat_start
async def start():
    try:
        meine_crew = RateMate().crew()
        cl.user_session.set("meine_crew", meine_crew)
        cl.user_session.set("simulated_agents", list(range(len(meine_crew.agents))))
    except Exception as e:
        await cl.Message(content=f"❌ Fehler: {e}").send()
        return

    # Sidebar Panel konfigurieren: URL + TAGS für Bedenken
    await cl.ChatSettings([
        TextInput(
            id="git_repository_url",
            label="🌐 Git Repository URL",
            placeholder="https://github.com/user/repo.git"
        ),
        Tags(
            id="custom_concerns",
            label="✍️ Architektur-Bedenken (Jedes Bedenken mit Enter bestätigen)",
            initial=[]
        )
    ]).send()

    cl.user_session.set("wizard_page", 1)
    cl.user_session.set("wizard_sub_step", 1)
    await render_wizard_page()

@cl.on_message
async def main(message: cl.Message):
    await cl.Message(content=f"Eingabe registriert: '{message.content}'").send() """