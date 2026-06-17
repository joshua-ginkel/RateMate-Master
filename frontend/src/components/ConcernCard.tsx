type Concern = {
    title: string;
    description: string;
    priority: string;
};

type ConcernCardProps = {
    concern: Concern;
};

export default function ConcernCard({
    concern
}: ConcernCardProps) {

    const priority =
        concern.priority.toLowerCase();

    return (
        <div
            className={`concern-card priority-${priority}`}
        >
            <div className="concern-header">

                <h5>
                    {concern.title}
                </h5>

                <span className="priority-badge">
                    {priority}
                </span>

            </div>

            <p className="concern-description">
                {concern.description}
            </p>

        </div>
    );
}