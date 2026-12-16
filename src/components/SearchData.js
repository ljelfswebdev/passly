export default function SearchData({ items }) {
  const data = { "@context": "https://schema.org", "@graph": items };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
