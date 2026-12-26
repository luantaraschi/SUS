"use client";

/** Last resort: the root layout itself failed, so no shared styles here. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeContent: "center",
          justifyItems: "center",
          gap: "1.25rem",
          padding: "1.5rem",
          textAlign: "center",
          background: "#1a0f12",
          color: "#fff0d6",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "2.5rem" }}>Caiu o pano</h1>
        <p style={{ margin: 0, maxWidth: "22rem", fontSize: "1.125rem", color: "#d9bf9d" }}>
          Alguma coisa quebrou nos bastidores. Sua vaga na sala continua guardada.
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            minHeight: "3.25rem",
            padding: "0 1.75rem",
            border: 0,
            borderRadius: "1.1rem",
            background: "#f0442e",
            color: "#1a0f12",
            fontSize: "1.25rem",
            fontWeight: 800,
            cursor: "pointer",
          }}
        >
          Abrir a cortina de novo
        </button>
      </body>
    </html>
  );
}
