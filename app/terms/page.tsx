import { PolicyPage } from "@/components/policy-page";
export const metadata = { title: "Terms of use" };
export default function Page() {
  return (
    <PolicyPage title="Terms of use">
      <h2>Using the education MVP</h2>
      <p>
        Moxie Learn is a hackathon research and study workspace. Check generated
        explanations against their sources before using them in coursework, a
        thesis or a resource-allocation decision. Follow your institution’s
        rules for AI-assisted work.
      </p>
      <h2>Materials you add</h2>
      <p>
        Upload materials you own or have permission to process. Keep sensitive
        student records, restricted research data and credentials out of the
        notebook. You can delete your projects from My desk.
      </p>
      <h2>Copyright concerns</h2>
      <p>
        If you believe material has been used without permission, contact the
        operator who shared this instance. Identify the work, the source or
        project in question, and how the operator can reach you. Do not include
        private notebook contents in a public report.
      </p>
      <h2>What is available</h2>
      <p>
        Live AI and research tools depend on the configured providers.
        Browser-launched compute and longer-running research jobs are planned
        features. The 14B Moxie 0.2 model remains in development.
      </p>
    </PolicyPage>
  );
}
