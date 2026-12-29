import { commentToHtml } from "@/lib/comments";

export function CommentBody({ body }: { body: string }) {
  return <p className="text-sm break-words" dangerouslySetInnerHTML={{ __html: commentToHtml(body) }} />;
}
