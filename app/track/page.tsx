import { Suspense } from "react";
import Track from "./Track";

export default function TrackPage() {
  return (
    <Suspense>
      <Track />
    </Suspense>
  );
}
