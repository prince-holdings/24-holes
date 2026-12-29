import { Link } from "react-router-dom";
import { Notice } from "@/components/ui/notice";

export default function NotFound() {
  return (
    <Notice title="There's nothing here">
      <Link to="/" className="underline">
        Back to your inspections
      </Link>
    </Notice>
  );
}
