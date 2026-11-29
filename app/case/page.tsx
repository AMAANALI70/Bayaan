import { Suspense } from "react";
import Conversation from "./Conversation";

export default function CasePage() {
  return (
    <Suspense>
      <Conversation />
    </Suspense>
  );
}
