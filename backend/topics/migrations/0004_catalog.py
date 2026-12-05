from django.db import migrations

# Subject areas, each with the topics learners look for most. Keywords are other names people type in search.
CATALOG = [
    (
        "Artificial Intelligence",
        "🤖",
        "Machines that learn, reason and create.",
        "AI, artificial intelligence",
        [
            ("Machine Learning", "📈", "Computers that learn patterns from data.", "ML"),
            ("Deep Learning", "🧠", "Learning with many-layered neural networks.", "DL"),
            ("Neural Networks", "🕸️", "Layers of simple units that learn together.", "NN, ANN"),
            (
                "Large Language Models",
                "💬",
                "AI that reads and writes text, like ChatGPT.",
                "LLM, GPT, ChatGPT, Claude",
            ),
            ("Generative AI", "✨", "AI that creates text, images, audio and code.", "GenAI, gen AI"),
            ("Prompt Engineering", "📝", "Writing instructions that get good AI answers.", "prompts"),
            ("Natural Language Processing", "🗣️", "Teaching computers to understand language.", "NLP"),
            ("Computer Vision", "👁️", "Teaching computers to understand images.", "CV, image recognition"),
            ("Reinforcement Learning", "🎯", "Learning by trial, error and reward.", "RL"),
            ("Retrieval-Augmented Generation", "🔎", "AI that looks up documents before answering.", "RAG"),
            ("AI Agents", "🦾", "AI that plans and uses tools to finish tasks.", "agents, agentic AI"),
            ("Transformers", "🔀", "The attention-based design behind modern AI.", "attention"),
            ("MLOps", "⚙️", "Training, shipping and monitoring models.", "ML ops"),
            ("AI Ethics", "⚖️", "Fairness, bias, privacy and safety in AI.", "responsible AI, bias"),
        ],
    ),
    (
        "Data Science",
        "📊",
        "Turn raw data into answers.",
        "data, analytics",
        [
            ("Statistics", "📐", "Describe data and measure uncertainty.", "stats, probability"),
            ("Data Analysis", "🔬", "Clean, explore and explain data.", "analytics"),
            ("Data Visualization", "📉", "Charts that make data clear.", "charts, dataviz"),
            ("Pandas", "🐼", "Python's table toolkit for data.", ""),
            ("NumPy", "🔢", "Fast arrays and maths in Python.", ""),
            ("Big Data", "🌊", "Data too large for one machine.", "Hadoop"),
            ("Apache Spark", "⚡", "Process big data across many machines.", "Spark, PySpark"),
            ("Data Engineering", "🏗️", "Pipelines that move and prepare data.", "ETL, ELT, pipelines"),
            ("Data Warehousing", "🏬", "Store data for reporting and analysis.", "warehouse, Snowflake, BigQuery"),
            ("Business Intelligence", "📋", "Dashboards and reports for decisions.", "BI, Power BI, Tableau"),
        ],
    ),
    (
        "Programming Languages",
        "💻",
        "The languages software is written in.",
        "coding, programming",
        [
            ("Python", "🐍", "A readable language for scripts, data and AI.", "py"),
            ("JavaScript", "🟨", "The language of the web browser.", "JS, ECMAScript"),
            ("TypeScript", "🔷", "JavaScript with types.", "TS"),
            ("Java", "☕", "A language for large apps and Android.", "JVM"),
            ("C", "🔤", "A small, fast language close to the hardware.", "C language"),
            ("C++", "➕", "C with classes, for speed-critical software.", "cpp, C plus plus"),
            ("C#", "🎼", "Microsoft's language for apps, games and .NET.", "C sharp, csharp, .NET"),
            ("Go", "🐹", "Google's simple language for servers.", "Golang"),
            ("Rust", "🦀", "Fast and memory-safe systems programming.", ""),
            ("Kotlin", "🟪", "A modern language for Android and the JVM.", ""),
            ("Swift", "🕊️", "Apple's language for iPhone and Mac apps.", "iOS"),
            ("PHP", "🐘", "A server language behind many websites.", ""),
            ("Ruby", "💎", "A friendly language, made famous by Rails.", "Rails"),
            ("SQL", "🧮", "The language for asking databases questions.", "queries"),
            ("R", "📏", "A language for statistics and data.", "R language"),
            ("Bash Scripting", "🐚", "Automate the command line.", "shell, bash, scripts"),
        ],
    ),
    (
        "Web Development",
        "🌐",
        "Build websites and web apps.",
        "web dev, frontend, backend, full stack",
        [
            ("HTML", "📄", "The structure of every web page.", ""),
            ("CSS", "🎨", "How web pages look and lay out.", "styles, Flexbox, Grid"),
            ("React", "⚛️", "Build interfaces from components.", "React.js, ReactJS"),
            ("Angular", "🅰️", "Google's framework for large web apps.", ""),
            ("Vue.js", "🟩", "A gentle framework for interactive pages.", "Vue"),
            ("Next.js", "▲", "React with routing and server rendering.", "Next"),
            ("Node.js", "🟢", "Run JavaScript on the server.", "Node, Express"),
            ("Django", "🎸", "Python's batteries-included web framework.", "DRF"),
            ("Flask", "🧪", "A small Python web framework.", ""),
            ("Spring Boot", "🌱", "Java's popular framework for web services.", "Spring"),
            ("REST APIs", "🔌", "How apps talk over HTTP.", "REST, API, RESTful"),
            ("GraphQL", "🕸️", "Ask an API for exactly the data you need.", ""),
            ("WebSockets", "🔄", "Live two-way messages between browser and server.", "real-time"),
            ("Web Performance", "🚀", "Make pages load and respond fast.", "Core Web Vitals, speed"),
            ("Web Accessibility", "♿", "Make the web usable for everyone.", "a11y, WCAG"),
        ],
    ),
    (
        "Mobile Development",
        "📱",
        "Build apps for phones and tablets.",
        "mobile apps",
        [
            ("Android Development", "🤖", "Build apps for Android phones.", "Android"),
            ("iOS Development", "🍎", "Build apps for iPhone and iPad.", "iOS, iPhone"),
            ("Flutter", "🦋", "One codebase for Android and iOS.", "Dart"),
            ("React Native", "📲", "Mobile apps with React.", ""),
        ],
    ),
    (
        "Databases",
        "🗄️",
        "Store, find and protect data.",
        "DB, database",
        [
            ("Relational Databases", "🧾", "Tables, keys and relations.", "RDBMS, SQL databases"),
            ("PostgreSQL", "🐘", "A powerful open-source relational database.", "Postgres"),
            ("MySQL", "🐬", "A popular open-source relational database.", "MariaDB"),
            ("MongoDB", "🍃", "A document database storing JSON-like data.", "Mongo"),
            ("Redis", "🟥", "A super-fast in-memory data store and cache.", "cache"),
            ("NoSQL", "🧩", "Databases beyond tables: documents, keys, graphs.", ""),
            ("Database Indexing", "📇", "Find rows fast without reading everything.", "indexes"),
            ("Transactions and ACID", "🔒", "Keep data correct when things go wrong.", "ACID, transactions"),
            ("Database Sharding", "🧱", "Split data across many servers.", "sharding, partitioning"),
            ("Elasticsearch", "🔍", "Full-text search over large data.", "search engine, OpenSearch"),
        ],
    ),
    (
        "Cloud Computing",
        "☁️",
        "Rent computing, storage and services on demand.",
        "cloud",
        [
            ("Microsoft Azure", "🔷", "Microsoft's cloud platform.", "Azure"),
            ("Google Cloud", "🌈", "Google's cloud platform.", "GCP"),
            ("Serverless", "⚡", "Run code without managing servers.", "Lambda, functions"),
            ("Infrastructure as Code", "📜", "Create cloud resources from code.", "IaC"),
            ("Terraform", "🌍", "Describe infrastructure in files and apply it.", "HCL"),
            ("Cloud Storage", "🪣", "Store files and objects in the cloud.", "S3, object storage, blob"),
            ("Load Balancing", "⚖️", "Spread traffic across many servers.", "load balancer"),
            ("Content Delivery Networks", "🛰️", "Serve content from near the user.", "CDN"),
            ("Virtualization", "🖥️", "Many virtual machines on one computer.", "VM, virtual machines, hypervisor"),
        ],
    ),
    (
        "Computer Networks",
        "📡",
        "How computers talk to each other.",
        "networking, network",
        [
            ("OSI Model", "🧱", "The seven layers of networking.", "OSI, layers"),
            ("TCP/IP", "📦", "The rules that carry data across the internet.", "TCP, UDP, IP"),
            ("DNS", "📒", "The internet's phone book.", "domain names"),
            ("HTTP and HTTPS", "🔐", "How browsers and servers talk.", "HTTP, HTTPS, TLS, SSL"),
            ("IP Addressing", "🏷️", "Addresses, subnets and CIDR.", "IPv4, IPv6, subnet, CIDR"),
            ("Routing", "🧭", "How packets find their way.", "routers, BGP"),
            ("Firewalls", "🧱", "Allow good traffic, block the rest.", "firewall"),
            ("VPN", "🕳️", "A private tunnel over a public network.", "virtual private network"),
            ("Wi-Fi", "📶", "How wireless networks work.", "wifi, wireless"),
        ],
    ),
    (
        "Cybersecurity",
        "🛡️",
        "Protect systems, data and people.",
        "security, cyber security, infosec",
        [
            ("Cryptography", "🔑", "Keep secrets with maths.", "encryption, hashing"),
            ("Authentication and Authorization", "🪪", "Who you are and what you may do.", "auth, login, MFA, 2FA"),
            ("OAuth and JWT", "🎟️", "Sign in with other services and carry tokens.", "OAuth, JWT, SSO, tokens"),
            ("OWASP Top 10", "🕷️", "The most common web app weaknesses.", "web security, XSS, SQL injection"),
            ("Network Security", "🧯", "Defend networks from attacks.", ""),
            ("Ethical Hacking", "🎩", "Authorized testing to find weaknesses first.", "penetration testing, pentest"),
            ("Zero Trust", "🚫", "Verify every request, trust nothing by default.", ""),
            ("Security Operations", "🚨", "Detect and respond to incidents.", "SOC, SIEM, incident response"),
        ],
    ),
    (
        "Operating Systems",
        "🖥️",
        "The software that runs the computer.",
        "OS",
        [
            ("Processes and Threads", "🧵", "How programs run side by side.", "process, thread"),
            ("Memory Management", "🧠", "How programs get and free memory.", "RAM, paging, virtual memory"),
            ("File Systems", "🗂️", "How files are stored on disk.", "files, storage"),
            ("CPU Scheduling", "⏱️", "Which program runs next.", "scheduler"),
            ("Concurrency", "🔀", "Doing many things at once, safely.", "locks, deadlock, async"),
            ("Windows", "🪟", "Microsoft's operating system.", ""),
        ],
    ),
    (
        "Computer Science Fundamentals",
        "🧠",
        "The ideas behind all software.",
        "CS, computer science",
        [
            ("Data Structures", "🧱", "Arrays, lists, trees, hash maps and more.", "DSA"),
            ("Algorithms", "🧮", "Step-by-step ways to solve problems.", "DSA"),
            ("Big O Notation", "📈", "How fast code grows with its input.", "complexity, time complexity"),
            ("Recursion", "🪆", "Functions that call themselves.", ""),
            ("Sorting Algorithms", "🔢", "Quick sort, merge sort and friends.", "sorting"),
            ("Graph Algorithms", "🗺️", "Paths, networks and connections.", "BFS, DFS, Dijkstra"),
            ("Dynamic Programming", "🧩", "Solve big problems from remembered small ones.", "DP"),
            ("Object-Oriented Programming", "🧸", "Objects, classes and inheritance.", "OOP, classes"),
            ("Functional Programming", "λ", "Programs built from pure functions.", "FP"),
            ("Design Patterns", "🧬", "Proven solutions to common design problems.", "patterns"),
            ("Compilers", "🏭", "How code becomes something a machine runs.", "interpreters"),
        ],
    ),
    (
        "Software Engineering",
        "🛠️",
        "Build software well, as a team.",
        "software development",
        [
            ("Git", "🌿", "Track changes and work together on code.", "version control, GitHub"),
            ("Software Testing", "✅", "Unit, integration and end-to-end tests.", "testing, unit tests, QA"),
            ("Agile and Scrum", "🏃", "Plan and deliver in short cycles.", "Agile, Scrum, sprints"),
            ("Clean Code", "🧼", "Code that others can read and change.", "refactoring"),
            ("System Design", "🏛️", "Design systems that scale.", "architecture, scalability"),
            ("Microservices", "🧩", "Split an app into small services.", ""),
            ("API Design", "📐", "Design APIs people enjoy using.", "API"),
            ("Software Architecture", "🏗️", "The big structure of a system.", "architecture"),
        ],
    ),
    (
        "Blockchain",
        "⛓️",
        "Shared records nobody can secretly change.",
        "web3, crypto",
        [
            ("Blockchain Basics", "🔗", "Blocks, chains, hashes and ledgers.", "distributed ledger"),
            ("Bitcoin", "₿", "The first cryptocurrency.", "BTC"),
            ("Ethereum", "💠", "A blockchain that runs programs.", "ETH"),
            ("Smart Contracts", "📜", "Programs that run on a blockchain.", "Solidity"),
            ("Consensus Algorithms", "🤝", "How a network agrees on the truth.", "proof of work, proof of stake"),
        ],
    ),
    (
        "Internet of Things",
        "📶",
        "Everyday devices connected to the internet.",
        "IoT",
        [
            ("Embedded Systems", "🔌", "Small computers inside devices.", "microcontrollers, firmware"),
            ("Arduino", "🔧", "Easy electronics and microcontrollers.", ""),
            ("Raspberry Pi", "🍓", "A tiny, cheap Linux computer.", ""),
            ("Sensors and Actuators", "🌡️", "How devices sense and act.", "sensors"),
            ("MQTT", "📨", "Lightweight messages between devices.", ""),
            ("Edge Computing", "🏞️", "Process data near where it is made.", "edge"),
        ],
    ),
    (
        "Emerging Technologies",
        "🔭",
        "Technology that is shaping what comes next.",
        "future tech, new tech",
        [
            ("Quantum Computing", "⚛️", "Computing with qubits.", "quantum, qubits"),
            (
                "Augmented and Virtual Reality",
                "🥽",
                "Blend or replace the world with digital scenes.",
                "AR, VR, XR, metaverse",
            ),
            ("Robotics", "🦿", "Machines that sense, think and move.", "robots, ROS"),
            ("5G", "📡", "The latest generation of mobile networks.", "mobile networks"),
            ("Self-Driving Cars", "🚗", "Vehicles that drive themselves.", "autonomous vehicles"),
        ],
    ),
    (
        "Game Development",
        "🎮",
        "Design and build video games.",
        "gamedev, games",
        [
            ("Unity", "🎲", "A popular engine for 2D and 3D games.", "Unity3D"),
            ("Unreal Engine", "🏔️", "An engine for high-end 3D games.", "Unreal, UE5"),
            ("Game Physics", "🏀", "Gravity, collisions and motion in games.", "physics engine"),
            ("Computer Graphics", "🖼️", "How computers draw 2D and 3D images.", "rendering, OpenGL, shaders"),
        ],
    ),
    (
        "UI and UX Design",
        "🎨",
        "Design products people love to use.",
        "UI, UX, user experience, design",
        [
            ("User Experience Research", "🧑‍🔬", "Learn what users really need.", "UX research, usability"),
            ("User Interface Design", "🖌️", "Layouts, colour, type and components.", "UI design, visual design"),
            ("Design Systems", "🧱", "Reusable components and rules for a product.", "components"),
            ("Prototyping", "📐", "Try ideas before building them.", "wireframes, Figma"),
        ],
    ),
]

# More topics for the existing DevOps area, and other names for the ones already there.
DEVOPS_MORE = [
    ("Jenkins", "🤵", "An automation server for builds and releases.", "build server"),
    ("GitHub Actions", "🐙", "Automate builds and tests in GitHub.", "workflows"),
    ("Ansible", "🅰️", "Configure many servers from simple files.", "configuration management"),
    ("Helm", "⎈", "Package and install apps on Kubernetes.", "charts"),
    (
        "Prometheus and Grafana",
        "📟",
        "Collect metrics and show them on dashboards.",
        "monitoring, observability, metrics",
    ),
    (
        "Logging and Observability",
        "🔭",
        "Logs, metrics and traces to see inside systems.",
        "observability, ELK, tracing",
    ),
    ("Site Reliability Engineering", "🧯", "Keep services reliable with engineering.", "SRE, SLO"),
]
DEVOPS_KEYWORDS = {
    "Kubernetes": "k8s, container orchestration",
    "CI/CD": "CI, CD, continuous integration, continuous delivery, pipelines",
    "AWS": "Amazon Web Services, EC2, S3, cloud",
    "Docker": "containers",
    "Linux": "Ubuntu, command line, terminal",
    "Nginx": "web server, reverse proxy",
}


def seed(apps, schema_editor):
    Topic = apps.get_model("topics", "Topic")
    last = Topic.objects.filter(owner=None, parent=None).order_by("-position").first()
    start = (last.position if last else 0) + 1

    def add(parent, title, emoji, description, keywords, position):
        topic, _ = Topic.objects.get_or_create(
            owner=None,
            parent=parent,
            title=title,
            defaults={"emoji": emoji, "description": description, "keywords": keywords, "position": position},
        )
        return topic

    for i, (title, emoji, description, keywords, children) in enumerate(CATALOG):
        area = add(None, title, emoji, description, keywords, start + i)
        for j, child in enumerate(children):
            add(area, *child, j)

    devops = Topic.objects.filter(owner=None, parent=None, title="DevOps").first()
    if devops:
        devops.keywords = "dev ops, operations"
        devops.save(update_fields=["keywords"])
        for title, keywords in DEVOPS_KEYWORDS.items():
            Topic.objects.filter(owner=None, parent=devops, title=title).update(keywords=keywords)
        count = devops.children.count()
        for j, child in enumerate(DEVOPS_MORE):
            add(devops, *child, count + j)


def unseed(apps, schema_editor):
    Topic = apps.get_model("topics", "Topic")
    Topic.objects.filter(owner=None, parent=None, title__in=[c[0] for c in CATALOG]).delete()
    Topic.objects.filter(owner=None, parent__title="DevOps", title__in=[c[0] for c in DEVOPS_MORE]).delete()


class Migration(migrations.Migration):
    dependencies = [("topics", "0003_keywords")]
    operations = [migrations.RunPython(seed, unseed)]
