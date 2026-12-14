import { Suspense } from 'react'
import { login, registerStudent } from './actions'

async function LoginForms({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  return (
    <>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <form action={login} className="flex flex-col gap-3">
        <input
          name="identifier"
          type="text"
          required
          placeholder="NIM (e.g. 2410817210007) or Org Username"
          className="rounded border px-3 py-2 text-sm"
        />
        <input
          name="password"
          type="password"
          required
          placeholder="Password"
          className="rounded border px-3 py-2 text-sm"
        />
        <button className="rounded bg-black px-3 py-2 text-sm text-white">
          Log in
        </button>
      </form>

      <hr className="my-2" />

      <form action={registerStudent} className="flex flex-col gap-3">
        <p className="text-xs font-medium text-zinc-500">
          Simulated ULM Student Account (Dev)
        </p>
        <input
          name="identifier"
          type="text"
          required
          placeholder="NIM (digits only)"
          className="rounded border px-3 py-2 text-sm"
        />
        <input
          name="full_name"
          type="text"
          required
          placeholder="Full Name"
          className="rounded border px-3 py-2 text-sm"
        />
        <input
          name="password"
          type="password"
          required
          minLength={6}
          placeholder="Password (min 6 chars)"
          className="rounded border px-3 py-2 text-sm"
        />
        <button className="rounded border px-3 py-2 text-sm">
          Register Student
        </button>
      </form>
    </>
  )
}

export default function LoginPage(props: {
  searchParams: Promise<{ error?: string }>
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-xl font-semibold">SILK ULM Sign in</h1>
      <Suspense fallback={<div>Loading...</div>}>
        <LoginForms searchParams={props.searchParams} />
      </Suspense>
    </main>
  )
}
