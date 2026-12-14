import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession, clearSession } from '@/lib/auth'

export default async function Home() {
  const session = await getSession()
  if (!session) redirect('/login')

  if (session.role === 'student') redirect('/vacancies')

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-semibold">Welcome, {session.full_name}</h1>
      <p className="text-zinc-600">
        Role: <span className="font-medium capitalize">{session.role}</span>
      </p>
      <div className="flex gap-3">
        {session.role === 'organization' && (
          <Link href="/organizer/events" className="rounded bg-black px-4 py-2 text-sm text-white">
            Manage events
          </Link>
        )}
        {session.role === 'admin' && (
          <Link href="/admin" className="rounded bg-black px-4 py-2 text-sm text-white">
            Admin dashboard
          </Link>
        )}
        <form action={async () => {
          'use server'
          await clearSession()
          redirect('/login')
        }}>
          <button className="rounded border px-4 py-2 text-sm">Logout</button>
        </form>
      </div>
    </main>
  )
}
