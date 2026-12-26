import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const COOKIE = 'kiosk_admin';
const MAX_AGE = 60 * 60 * 24 * 30; // 30일

function sign(value: string, key: string): Buffer {
  return createHmac('sha256', key).update(value).digest();
}

/** ADMIN_PASSWORD가 설정되지 않았으면 항상 실패한다. */
export function checkPassword(input: string): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  // 길이가 달라도 비교 시간이 같도록 해시끼리 비교
  return timingSafeEqual(sign(input, 'compare'), sign(password, 'compare'));
}

export async function startAdminSession(): Promise<void> {
  const expires = String(Date.now() + MAX_AGE * 1000);
  const token = `${expires}.${sign(expires, process.env.ADMIN_PASSWORD!).toString('hex')}`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE,
  });
}

/** 비밀번호를 바꾸면 기존 로그인은 모두 풀린다. */
export async function isAdmin(): Promise<boolean> {
  const password = process.env.ADMIN_PASSWORD;
  const [expires, mac] = ((await cookies()).get(COOKIE)?.value ?? '').split('.');
  if (!password || !expires || !mac || !(Number(expires) > Date.now())) return false;
  const given = Buffer.from(mac, 'hex');
  const expected = sign(expires, password);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** 관리자가 아니면 401 응답을, 관리자면 null을 돌려준다. */
export async function denyUnlessAdmin(): Promise<NextResponse | null> {
  return (await isAdmin()) ? null : NextResponse.json({ error: 'unauthorized' }, { status: 401 });
}
