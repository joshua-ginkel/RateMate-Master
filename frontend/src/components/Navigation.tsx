interface NavigationProps {
  currentPage: number;
  totalPages: number;
  onPrevious: () => void;
  onNext: () => void;
}

export default function Navigation({
  currentPage,
  totalPages,
  onPrevious,
  onNext
}: NavigationProps) {

  return (
    <div className="navigation">
      <button
        onClick={onPrevious}
        disabled={currentPage === 0}
      >
        Previous
      </button>

      <span>
        {currentPage + 1} / {totalPages}
      </span>

      <button
        onClick={onNext}
        disabled={currentPage === totalPages - 1}
      >
        Next
      </button>
    </div>
  );
}