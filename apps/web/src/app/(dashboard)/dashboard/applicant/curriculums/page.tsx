import Link from "next/link";

export default function CurriculumsPage() {
  return (
    <div>
      <p className="max-w-2xl text-[var(--muted)]">
        Una versión publicada no se edita. El cambio crea otra versión y los avales anteriores dejan de servir para el documento nuevo.
      </p>
      <Link href="/dashboard/applicant/curriculums/create" className="mt-6 inline-block rounded-full bg-primary px-4 py-2 font-semibold text-white">
        Nueva versión
      </Link>
    </div>
  );
}
