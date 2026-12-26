import type { Metadata } from 'next';
import { isAdmin } from '@/lib/auth';
import LoginForm from './LoginForm';

export const metadata: Metadata = { title: '관리자' };

export default async function Layout({ children }: { children: React.ReactNode }) {
  return (await isAdmin()) ? <>{children}</> : <LoginForm />;
}
