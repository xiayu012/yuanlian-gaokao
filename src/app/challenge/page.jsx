'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loading } from '@/components/ui';

// 难题已并入“继续”的一条线
export default function Challenge() {
  const router = useRouter();
  useEffect(() => { router.replace('/go'); }, [router]);
  return <Loading />;
}
