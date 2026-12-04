/** Ícones em traço fino (24×24), desenhados à mão para não depender de biblioteca. */
type P = { className?: string };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const IconOverview = ({ className }: P) => (
  <svg {...base} className={className}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="4.5" rx="1.5" /><rect x="13.5" y="11" width="7" height="9.5" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /></svg>
);
export const IconFinance = ({ className }: P) => (
  <svg {...base} className={className}><path d="M3.5 20.5h17" /><path d="M6 16.5v-5" /><path d="M10.5 16.5v-9" /><path d="M15 16.5v-6.5" /><path d="M19.5 16.5V5" /></svg>
);
export const IconSuppliers = ({ className }: P) => (
  <svg {...base} className={className}><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" /><path d="M3.5 7.5 12 12l8.5-4.5" /><path d="M12 12v9" /></svg>
);
export const IconCustomers = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4" /><path d="M18 14.9c1.8.7 3 2.4 3.5 5.1" /></svg>
);
export const IconLogout = ({ className }: P) => (
  <svg {...base} className={className}><path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" /><path d="M10 16.5 5.5 12 10 7.5" /><path d="M5.5 12h10" /></svg>
);
export const IconArrow = ({ className }: P) => (
  <svg {...base} className={className}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
);
export const IconBack = ({ className }: P) => (
  <svg {...base} className={className}><path d="M19 12H5" /><path d="m11 18-6-6 6-6" /></svg>
);
export const IconCalendar = ({ className }: P) => (
  <svg {...base} className={className}><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 9.5h17" /><path d="M8 3v4" /><path d="M16 3v4" /></svg>
);
