interface FileUploadProps {
  files: File[];
  onChange: (files: File[]) => void;
}

export default function FileUpload({
  files,
  onChange
}: FileUploadProps) {

  return (
    <>
      <input
        type="file"
        multiple
        onChange={(e) =>
          onChange(
            Array.from(e.target.files || [])
          )
        }
      />

      <ul>
        {files.map((file) => (
          <li key={file.name}>
            {file.name}
          </li>
        ))}
      </ul>
    </>
  );
}