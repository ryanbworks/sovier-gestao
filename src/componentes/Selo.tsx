export function Selo({ n, rotulo, className = "" }: { n: number; rotulo: string; className?: string }) {
  return (
    <span className={`relative grid h-6 min-w-7 place-items-center rounded-full bg-selo px-2 text-sm font-bold text-tinta ${className}`}>
      <span>
        {n}
        <span className="sr-only"> {rotulo}</span>
      </span>
    </span>
  );
}
