'use server'

import { redirect } from 'next/navigation'
import { clearSession, createSession, hashPassword, verifyPassword } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const identifier = String(formData.get('identifier') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!identifier || !password) {
    redirect('/login?error=NIM/Username+and+password+required')
  }

  const supabase = createClient()
  const { data: user } = await supabase
    .from('profiles')
    .select('id, identifier, full_name, role, password_hash')
    .eq('identifier', identifier)
    .maybeSingle()

  if (!user || !verifyPassword(password, user.password_hash)) {
    redirect('/login?error=Invalid+credentials')
  }

  await createSession({
    id: user.id,
    identifier: user.identifier,
    full_name: user.full_name,
    role: user.role,
  })

  redirect('/')
}

// ponytail: simulated ULM student signup; replace with real ULM auth check when API exists
export async function registerStudent(formData: FormData) {
  const identifier = String(formData.get('identifier') ?? '').trim()
  const fullName = String(formData.get('full_name') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!/^\d{8,20}$/.test(identifier)) {
    redirect('/login?error=Valid+numeric+NIM+required')
  }
  if (!fullName || password.length < 6) {
    redirect('/login?error=Full+name+and+6%2B+char+password+required')
  }

  const supabase = createClient()
  const { data: user, error } = await supabase
    .from('profiles')
    .insert({
      identifier,
      full_name: fullName,
      role: 'student',
      password_hash: hashPassword(password),
    })
    .select('id, identifier, full_name, role')
    .single()

  if (error || !user) {
    redirect(`/login?error=${encodeURIComponent(error?.message ?? 'Registration failed')}`)
  }

  await createSession(user)
  redirect('/')
}

export async function logout() {
  await clearSession()
  redirect('/login')
}
