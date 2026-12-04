export type TeamMember = {
  name: string;
  role: string;
  bio?: string;
  photo?: string;
};

export const TEAM: TeamMember[] = [
  {
    name: "Goodnews Aniete",
    role: "Chief Executive Officer (CEO)",
    bio: "Leads Verified Properties and sets the company's direction, with responsibility for partnerships, commercial decisions and the company's public commitments.",
    // photo: "/team/goodnews-aniete-ceo.jpg",
  },
  {
    name: "Felix Nwode",
    role: "Chief Technical Officer",
    bio: "Leads the technology behind the Verified Properties platform, including the website, the property marketplace and the systems that support enquiries and verification.",
    photo: "/team/felix-nwode-cto.jpg",
  },
  {
    name: "Mainassara Tyanye",
    role: "Chief Financial Officer (CFO)",
    bio: "Oversees the company's finances, including financial planning, reporting and the controls that keep the business accountable.",
    photo: "/team/mainassara-cfo.jpg",
  },
  {
    name: "Confidence Ojomah",
    role: "Chief Legal Officer",
    bio: "Leads legal and compliance for the company, including the terms that govern the platform, partner agreements and the legal consultant service.",
    photo: "/team/confidence-ojomah-clo.jpg",
  },
  {
    name: "Zubaidah Shuayb",
    role: "Chief Software Architect",
    bio: "Designs the software architecture behind the platform, so that its systems stay reliable, secure and ready to grow.",
    photo: "/team/zubaidah-shuayb-csa.jpg",
  },
  {
    name: "Blessing Ihekoronye",
    role: "Director of Corporate Communications",
    bio: "Leads corporate communications, including how Verified Properties explains its services to customers, partners and the public.",
    photo: "/team/blessing-director.jpg",
  },
  {
    name: "Ishaya Daniel",
    role: "Marketing Operations",
    bio: "Runs marketing operations, coordinating how Verified Properties reaches people and keeps its published content accurate and responsible.",
    photo: "/team/ishaya-daniel-marketing.jpg",
  },
  {
    name: "Silver Imahle",
    role: "Head of Cybersecurity",
    bio: "Leads cybersecurity, protecting customer data, accounts and the systems that support the platform.",
    photo: "/team/silver-imahle-cybersecurity.jpg",
  },
];

// { name: "", role: "", bio: "", photo: "/team/.jpg" }
