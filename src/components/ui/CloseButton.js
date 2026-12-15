export default function CloseButton({ label, onClick, className = "" }) {
  const classes = ["close-button", className].filter(Boolean).join(" ");

  return (
    <button className={classes} type="button" aria-label={label || "Cerrar"} onClick={onClick}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M6 6 18 18M18 6 6 18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
