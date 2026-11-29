import Review from "./Review";

export default async function ComplaintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Review id={id} />;
}
