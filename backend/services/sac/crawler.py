import os
from pathlib import Path
import httpx
from urllib.parse import urljoin, urlparse
from bs4 import BeautifulSoup
from bs4.element import Tag
from services.rag_service import rag_service
from services.sac.utils import log_progress

class SACCrawler:
    def __init__(self):
        self.rag_service = rag_service

    async def crawl_and_save_documentation(self, start_url: str, workspace_path: str, workspace_id: str):
        visited_urls = set()
        urls_to_visit = [start_url]
        
        parsed_start_url = urlparse(start_url)
        base_domain = parsed_start_url.netloc

        await log_progress(f"[CRAWLER] Start crawling: {start_url}")

        async with httpx.AsyncClient(follow_redirects=True, timeout=10.0) as client:
            while urls_to_visit:
                current_url = urls_to_visit.pop(0)
                
                if current_url in visited_urls:
                    continue
                    
                try:
                    await log_progress(f"[CRAWLER] Loading page: {current_url}")
                    response = await client.get(current_url)
                    
                    if response.status_code != 200:
                        await log_progress(f"[CRAWLER] Skipping {current_url} - status {response.status_code}")
                        continue
                        
                    visited_urls.add(current_url)
                    soup = BeautifulSoup(response.text, "html.parser")
                    
                    url_path = urlparse(current_url).path.strip("/")
                    if not url_path or url_path.endswith((".html", ".htm")):
                        filename = url_path if url_path else "index.html"
                    else:
                        filename = f"{url_path.replace('/', '_')}.html"
                        
                    file_save_path = os.path.join(workspace_path, filename)
                    
                    with open(file_save_path, "w", encoding="utf-8") as f:
                        f.write(response.text)

                    await log_progress(f"[CRAWLER] Saved {filename}")
                    
                    enqueued_links = 0
                    for link in soup.find_all("a", href=True):
                        if isinstance(link, Tag):
                            href = link.get("href")       
                            if href and isinstance(href, str):
                                absolute_url = urljoin(current_url, href).split("#")[0]
                            else:
                                continue
                        else:
                            continue
                        
                        parsed_abs_url = urlparse(absolute_url)

                        if parsed_abs_url.scheme not in {"http", "https"}:
                            continue
                        
                        if (parsed_abs_url.netloc == base_domain and 
                            absolute_url not in visited_urls and 
                            absolute_url not in urls_to_visit):
                            
                            if not absolute_url.lower().endswith(('.pdf', '.png', '.jpg', '.zip')):
                                urls_to_visit.append(absolute_url)
                                enqueued_links += 1

                    await log_progress(f"[CRAWLER] Parsed {filename} | internal links queued: {enqueued_links}")
                                
                except Exception as e:
                    await log_progress(f"[CRAWLER] Fehler bei {current_url}: {str(e)}")
                    continue

        await log_progress(f"[CRAWLER] Fertig! {len(visited_urls)} Seiten im Workspace gespeichert.")
        
        # Start-URL speichern für direkte Anzeige im Frontend
        start_url_file = os.path.join(workspace_path, "crawl_start_url.txt")
        with open(start_url_file, "w", encoding="utf-8") as f:
            f.write(start_url)
        await log_progress(f"[CRAWLER] Start-URL gespeichert: {start_url}")
        
        await rag_service.prepare_html_documentation(workspace_id, Path(workspace_path))