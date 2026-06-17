""" from pathlib import Path


class ChunkingService:

    CHUNK_SIZE = 2000
    CHUNK_OVERLAP = 200

    def chunk_repository(self, repo_path: str):
        chunks = []

        for file in Path(repo_path).rglob("*"):

            if not file.is_file():
                continue

            if file.suffix not in {
                ".java",
                ".kt",
                ".py",
                ".ts",
                ".js",
                ".md",
                ".adoc",
                ".yaml",
                ".yml",
            }:
                continue

            try:
                content = file.read_text(
                    encoding="utf-8",
                    errors="ignore"
                )

                chunks.extend(
                    self.chunk_text(
                        str(file),
                        content
                    )
                )

            except Exception as ex:
                print(f"Chunking failed for {file}: {ex}")

        return chunks

    def chunk_text(
        self,
        file_path: str,
        content: str
    ) -> list[dict]:

        if not content.strip():
            return []

        chunks = []

        start = 0
        chunk_index = 0

        while start < len(content):

            end = start + self.CHUNK_SIZE

            chunk_content = content[start:end]

            chunks.append(
                {
                    "path": file_path,
                    "chunk_index": chunk_index,
                    "content": chunk_content,
                }
            )

            chunk_index += 1

            start += (
                self.CHUNK_SIZE
                - self.CHUNK_OVERLAP
            )

        return chunks """