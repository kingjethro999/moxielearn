import Image from "next/image";

const members = [
  {
    name: "King Jethro Jerry",
    role: "Team lead",
    src: "/team/kingjethrojerry.jpg",
    alt: "King Jethro Jerry",
    bio: "King Jethro Jerry leads the team as a full-stack and AI engineer with a cybersecurity specialization, building cross-platform apps across web, mobile, and backend. He is co-founder and CEO of Zelthia, has taught React and React Native at Lincoln University College, and built a Python liveness-detection engine for KYC at WITTY. He maintains over 77 open-source repositories, including Zyrk, Goo, and PromptDock, and personally trained Moxie, the fine-tuned model powering the project. His experience teaching students directly is what shaped Moxie Learn's core problem statement.",
  },
  {
    name: "Haku Clement",
    role: "Backend and data engineer",
    src: "/team/hakuclement.jpeg",
    alt: "Haku Clement",
    bio: 'Haku Clement is a software and electrical engineer who builds backend services and data systems for web and desktop applications, handling Moxie Learn\'s data pipeline and dataset infrastructure. He brings an unusual second skill set to the team as a writer and storyteller: an alumnus of the Purple Hibiscus Trust Workshop run by Chimamanda Adichie, with work shortlisted for the African Writers Award, the Afritondo Short Story Prize, and the Toyin Falola Prize. He collaborated with the Goethe Institut on an international young adult fiction anthology (his story "Burden" appears in its English, French, and Kiswahili editions) and holds a Gulliver Travel Research Grant in the United States. That combination of engineering precision and narrative instinct shaped how Moxie Learn explains data back to the people using it.',
  },
  {
    name: "Hadiya",
    role: "Computer science student",
    src: "/icon.png",
    alt: "Moxie Learn mark",
    bio: "Hadiya is a computer science student and the newest builder on the team, joining to learn how a real product gets shipped under hackathon pressure. What draws him to the field is the chance to learn new technologies, solve real-world problems, and turn ideas into working applications through code. On this project he represents the exact user Moxie Learn is built for: a student still building confidence, who needs a workspace that makes finding a trustworthy answer less intimidating than asking around.",
  },
];

export function Team() {
  return (
    <section className="team" id="team">
      <h2>
        Meet the <em>team.</em>
      </h2>
      <div className="team-grid">
        {members.map((member) => (
          <article key={member.name} className="team-member">
            <div
              className={
                "team-photo" +
                (member.src === "/icon.png" ? " team-photo-mark" : "")
              }
            >
              <Image
                src={member.src}
                alt={member.alt}
                width={480}
                height={480}
                unoptimized={member.src === "/icon.png"}
              />
            </div>
            <h3>{member.name}</h3>
            <p className="team-role">{member.role}</p>
            <p className="team-bio">{member.bio}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
