import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="error-page">
      <h1>Страница не найдена</h1>
      <Link className="btn" href="/dashboard">
        Перейти к обзору
      </Link>
    </main>
  );
}
