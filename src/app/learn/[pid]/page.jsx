'use client';
import { use } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';
import { nextLesson } from '@/lib/engine.mjs';
import { LessonLoader } from '@/components/Lesson';
import { Loading } from '@/components/ui';

// 从课表、知识地图直接打开某一课
export default function LearnPage({ params }) {
  const { pid } = use(params);
  const { graph, st } = useApp() || {};
  const router = useRouter();
  if (!graph || !st) return <Loading />;
  const goNext = () => {
    const n = nextLesson(st, graph);
    router.push(n ? `/learn/${n.id}` : '/');
  };
  return <LessonLoader pid={pid} onNext={goNext} />;
}
