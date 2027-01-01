import { SEO } from "../components/SEO";
import { FeedbackForm } from "../components/Community";
import "./site.css";

export function FeedbackPage() {
  return <main className="ys">
    <SEO title="Leave feedback" description="Rate your experience with Yobby Technologies." path="/feedback" />
    <h1>How did we do?</h1>
    <p>Your rating and words help other clients. We review each one before it is shown.</p>
    <FeedbackForm />
  </main>;
}
