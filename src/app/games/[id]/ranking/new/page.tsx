import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SpinMeasure } from '@/components/spin/SpinMeasure';
import { getGame } from '@/lib/games';
import { SPIN_RANKING_GAMES, hasSpinRanking } from '@/lib/spin-records/input';

type Params = { id: string };
type Props = { params: Promise<Params> };

export function generateStaticParams(): Params[] {
  return SPIN_RANKING_GAMES.map((id) => ({ id }));
}

export const dynamicParams = false;

export const metadata: Metadata = {
  title: '팽이 기록 올리기',
  // 폼 화면이라 검색에 실을 것이 없다.
  robots: { index: false, follow: true },
};

/**
 * 팽이 기록 올리기 (IDE-047)
 *
 * 재기와 보내기가 전부 브라우저 안의 일이라(`SpinMeasure`) 이 페이지는 껍데기다.
 */
export default async function NewSpinRecordPage({ params }: Props) {
  const { id } = await params;
  const game = getGame(id);
  if (!game || !hasSpinRanking(id)) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href={`/games/${id}/ranking`}
        className="text-sm text-muted-foreground hover:underline"
      >
        ← {game.title} 랭킹
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">
        팽이 기록 올리기
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        휴대폰을 고정하고 경기장 네 모서리가 다 보이게 찍은 영상을 고르면,
        팽이가 돈 시간을 0.01초까지 재 드립니다.
      </p>
      <div className="mt-6">
        <SpinMeasure gameId={id} rankingHref={`/games/${id}/ranking`} />
      </div>
    </div>
  );
}
