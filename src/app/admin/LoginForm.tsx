'use client';
import { useState } from 'react';

export default function LoginForm() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) { location.reload(); return; }
      setError(res.status === 401 ? '비밀번호가 맞지 않습니다' : '서버에 비밀번호가 설정되지 않았습니다');
    } catch {
      setError('인터넷 연결을 확인해주세요');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <form onSubmit={submit} className="bg-white rounded-3xl shadow-lg p-8 w-full max-w-sm">
        <h1 className="text-2xl font-black text-slate-800 text-center mb-6">관리자 로그인</h1>
        <label htmlFor="password" className="block text-sm font-bold text-slate-600 mb-2">비밀번호</label>
        <input id="password" type="password" autoComplete="current-password" autoFocus
          value={password} onChange={e => setPassword(e.target.value)}
          className="w-full border border-slate-200 rounded-xl px-4 py-3 text-lg" />
        {error && <p role="alert" className="text-sm font-bold text-red-500 mt-3">{error}</p>}
        <button type="submit" disabled={!password || loading}
          className="w-full mt-6 py-4 rounded-2xl text-lg font-bold text-white bg-blue-600 active:bg-blue-700 disabled:bg-slate-300">
          {loading ? '확인 중...' : '들어가기'}
        </button>
      </form>
    </div>
  );
}
