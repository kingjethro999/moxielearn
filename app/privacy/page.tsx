import { PolicyPage } from "@/components/policy-page";
export const metadata = { title: "Privacy" };
export default function Page() {
  return (
    <PolicyPage title="Privacy">
      <h2>What your notebook stores</h2>
      <p>
        Neon stores accounts, project titles, conversations, saved sources,
        notes and study sets. Guest access uses an HTTP-only browser cookie.
        Signing in can move guest projects into your account. Unfinished note
        edits also use this tab’s session storage.
      </p>
      <h2>When information leaves the notebook</h2>
      <p>
        When you ask Moxie a question or generate study materials, the server
        sends relevant project context to a configured inference provider.
        Depending on availability, this can be Groq, Google Gemini, NVIDIA or
        Neon AI Gateway. Each chat message triggers a web search and an attempt
        to read relevant public pages. Search providers receive a query derived
        from your message, public research history and retrieved public evidence.
        Moxie keeps file contents and private field notes out of web search
        queries. Page readers receive public URLs. Research activity records
        the sources used and any steps that could not finish.
      </p>
      <p>
        Uploads can be stored in a private Neon bucket. Images can also use
        authenticated Cloudinary storage. Image analysis and audio transcription
        send the selected file to a configured model. Files attached in chat
        also appear in that project’s source library. Emailing a study set sends
        its text to your verified address through Gmail.
      </p>
      <h2>Your choices</h2>
      <p>
        Notes, the data explorer and saved study sets can be used independently
        of chat. Remove individual sources or notes inside the project. Delete a
        project from My desk to remove its stored originals and project records.
        Removing a source does not rewrite notes or replies that already quoted
        it. Providers apply their own retention policies to requests they
        received.
      </p>
      <p>
        For an account or content-removal request, contact the organizer who
        shared your Moxie Learn instance. Share the project title privately and
        keep personal study material out of public comments.
      </p>
    </PolicyPage>
  );
}
