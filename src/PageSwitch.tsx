import { usePage, type Page } from './usePage';

const PAGES: { id: Page; name: string }[] = [
  { id: 'cartesian', name: 'Cartesian' },
  { id: 'polar', name: 'Polar' },
];

// Switches between the two coordinate systems
export function PageSwitch({ className }: { className: string }) {
  const page = usePage();
  return (
    <nav aria-label="Coordinates" className="inline-flex overflow-hidden rounded-lg border border-gray-300 dark:border-gray-600">
      {PAGES.map(({ id, name }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={page === id ? 'page' : undefined}
          className={`touch-manipulation font-medium ${className} ${page === id ? 'bg-blue-600 text-white' : 'text-gray-700 dark:text-gray-300'}`}
        >
          {name}
        </a>
      ))}
    </nav>
  );
}
