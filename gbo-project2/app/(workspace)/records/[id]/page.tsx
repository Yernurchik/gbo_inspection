import { RecordDetailsPage } from '@/_pages/record-details';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecordDetailsPage id={id} />;
}
