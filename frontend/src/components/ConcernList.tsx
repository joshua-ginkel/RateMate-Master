import ConcernCard from "./ConcernCard";

type Concern = {
  title: string;
  description: string;
  priority: string;
};

type ConcernListProps = {
  concerns: Concern[];
};

export default function ConcernList({
  concerns
}: ConcernListProps) {

  if (concerns.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        marginLeft: "20px",
        marginBottom: "20px"
      }}
    >
      <h4>
        Simulierte Zweifel
      </h4>

      <div className="concern-list">

        {concerns.map(
          (concern, index) => (
            <ConcernCard
              key={index}
              concern={concern}
            />
          )
        )}

      </div>
    </div>
  );
}