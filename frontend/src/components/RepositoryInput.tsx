interface RepositoryInputProps {
  value: string;
  onChange: (value: string) => void;
}

export default function RepositoryInput({
  value,
  onChange
}: RepositoryInputProps) {

  return (
    <input
      type="url"
      placeholder="GitHub or GitLab Repository URL"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}