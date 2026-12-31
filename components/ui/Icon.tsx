const paths = {
  extensions: "M4 4h5a3 3 0 1 1 6 0h5v5a3 3 0 1 1 0 6v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 0 0-6z",
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  share: "M12 15V3m-4 4 4-4 4 4M5 11H4v10h16V11h-1",
  pencil: "M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1z M14 6l4 4",
  check: "m5 12 4 4L19 6",
  subscriptions:
    "M4 4a16 16 0 0 1 16 16M4 10a10 10 0 0 1 10 10M7 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  captions: "M2 4h20v16H2z M10 10H6v4h4m8-4h-4v4h4",
  image: "M3 3h18v18H3z M3 18l6-7 4 4 3-3 5 5 M16 7h1v1h-1z",
  music: "M9 17V5l12-2v12M9 17a3 3 0 1 1-3-3h3m12 1a3 3 0 1 1-3-3h3",
  video: "M3 5h13v14H3z M16 10l6-4v12l-6-4",
  sort: "M8 20V4L4 8m4-4 4 4m4-4v16l-4-4m4 4 4-4",
  filter: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z",
  disk: "M3 14h18v6H3z M3 14l3-10h12l3 10 M16 17h1",
  paste: "M9 4H5v17h14V4h-4 M9 2h6v5H9z",
  link: "M10 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2 M14 10a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
  folder: "M2 5h8l2 3h10v12H2z M2 11h20",
  trash: "M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15M10 10v7m4-7v7",
  play: "M6 3l14 9-14 9z",
  queue: "M3 6h18M3 12h12M3 18h8m8-5v8m-3-3 3 3 3-3",
  close: "M5 5l14 14M19 5 5 19",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="19"
      height="19"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
