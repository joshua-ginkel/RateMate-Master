import { useState } from "react";

import DICPage from "./pages/DICPage";
import SACPage from "./pages/SACPage";
import DQCPage from "./pages/DQCPage";
import ACCPage from "./pages/ACCPage";
import CQCPage from "./pages/CQCPage";

import Navigation from "./components/Navigation";

const pages = [
  {
    title: "Driver Integrity Check (DIC)",
    component: <DICPage />
  },
  {
    title: "Solution Adequacy Check (SAC)",
    component: <SACPage />
  },
  {
    title: "Documentation Quality Check (DQC)",
    component: <DQCPage />
  },
  {
    title: "Architecture Compliance Check (ACC)",
    component: <ACCPage />
  },
  {
    title: "Code Quality Check (CQC)",
    component: <CQCPage />
  }
];

export default function App() {

  const [pageIndex, setPageIndex] =
    useState(0);

  return (
    <div className="container">

      <h1>
        Architecture Evaluation Assistant
      </h1>

      <h2>
        {pages[pageIndex].title}
      </h2>

      {pages[pageIndex].component}

      <Navigation
        currentPage={pageIndex}
        totalPages={pages.length}
        onPrevious={() =>
          setPageIndex((p) => p - 1)
        }
        onNext={() =>
          setPageIndex((p) => p + 1)
        }
      />
    </div>
  );
}