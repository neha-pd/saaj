/** The dashboard's own line icons, one for each page. */
const PATHS = {
  today: <><path d="M12 3v2M12 19v2M4.2 7.5l1.7 1M18.1 15.5l1.7 1M4.2 16.5l1.7-1M18.1 8.5l1.7-1" /><circle cx="12" cy="12" r="4" /></>,
  orders: <><path d="M5 8h14l1 13H4L5 8z" /><path d="M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5" /></>,
  sarees: <path d="M4 5h16v4H4zM4 9h16v4H4zM4 13h16v6H4z" />,
  customers: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.8 2.9-6 6.5-6s6.5 2.2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5" /></>,
  instagram: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17 7h.01" /></>,
  website: <path d="M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01" />,
  posters: <><path d="M5 3h14v18H5zM8 7h8M8 17h5" /><circle cx="12" cy="12" r="2" /></>,
  visitors: <path d="M4 20V11M10 20V5M16 20v-7M21 20H2" />,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  more: <path d="M4 7h16M4 12h16M4 17h16" />,
  shop: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  photo: <><path d="M3 6h5l1.5-2h5L16 6h5v14H3z" /><circle cx="12" cy="13" r="4" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></>,
  spark: <path d="M12 3l2 6.5 6.5 2-6.5 2L12 20l-2-6.5-6.5-2 6.5-2L12 3z" />,
  download: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 23 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    {PATHS[name]}
  </svg>
);
