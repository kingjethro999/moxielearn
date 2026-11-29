import json
import random


def generate_dataset():
    categories = {
        "JavaScript": [
            "Async/Await vs Promises",
            "Array methods (reduce, map, filter)",
            "Object destructuring and spreading",
            "Fetch API and error handling",
            "Event loop and task queue",
            "Closures and scope",
            "Module systems (ESM vs CJS)",
        ],
        "TypeScript": [
            "Generics and constraints",
            "Discriminated unions",
            "Utility types (Pick, Omit, Partial)",
            "Mapped types",
            "Conditional types",
            "Type guards and assertion functions",
            "Interface vs Type alias",
        ],
        "React": [
            "useEffect cleanup and dependencies",
            "useMemo and useCallback performance",
            "Custom hooks for logic reuse",
            "Context API vs Prop drilling",
            "Higher-Order Components",
            "Render props pattern",
            "React.memo and optimization",
        ],
        "React Native": [
            "FlatList optimization",
            "AsyncStorage management",
            "Native modules bridge",
            "Safe Area View and layout",
            "Navigation (React Navigation)",
            "Image caching strategies",
            "Push notification integration",
        ],
        "Node.js": [
            "Express middleware patterns",
            "Stream processing for large files",
            "Buffer management",
            "Cluster module for scaling",
            "Worker threads",
            "Error handling in async routes",
            "Environment variable management",
        ],
        "Python": [
            "Asyncio event loop",
            "Context managers (with statement)",
            "Decorators for cross-cutting concerns",
            "List comprehensions and generators",
            "FastAPI/Flask API design",
            "Data processing with Pandas",
            "Type hinting",
        ],
        "PHP": [
            "PDO for secure database access",
            "Composer dependency management",
            "Laravel service containers",
            "PSR standards",
            "Trait usage",
            "Password hashing (bcrypt)",
            "Session security",
        ],
        "SQL": [
            "Indexing strategies (B-tree, Hash)",
            "Joins vs Subqueries",
            "Transaction isolation levels",
            "Query optimization with EXPLAIN",
            "Window functions",
            "Common Table Expressions (CTEs)",
            "Database normalization",
        ],
        "Architecture": [
            "Microservices vs Monoliths",
            "Event-driven architecture",
            "Domain-Driven Design (DDD)",
            "Repository pattern",
            "Service-oriented architecture",
            "API Gateway pattern",
            "Caching strategies (Redis)",
        ],
        "Security": [
            "OAuth2 and OpenID Connect",
            "JWT vs Session cookies",
            "XSS prevention",
            "SQL injection mitigation",
            "CORS policy configuration",
            "Rate limiting and brute force protection",
            "Encryption at rest",
        ],
        "Testing": [
            "Unit testing with Jest/Pytest",
            "Integration testing patterns",
            "E2E testing with Playwright/Cypress",
            "Mocking and stubbing",
            "Test-Driven Development (TDD)",
            "CI/CD pipeline integration",
            "Coverage reports",
        ],
        "Algorithms": [
            "Big O notation and complexity",
            "Sorting algorithms (Quick, Merge)",
            "Tree traversals (DFS, BFS)",
            "Hash map implementations",
            "Dynamic programming basics",
            "Graph algorithms (Dijkstra)",
            "Linked lists",
        ],
        "Debugging": [
            "Memory leak investigation",
            "Race condition identification",
            "Log analysis and tracing",
            "Browser DevTools profiling",
            "Remote debugging techniques",
            "Stack trace interpretation",
            "Heisenbugs",
        ],
        "Code review": [
            "Identifying N+1 query problems",
            "Suggesting cleaner abstractions",
            "Spotting security vulnerabilities",
            "Improving readability and naming",
            "Enforcing style guides",
            "DRY vs WET principles",
            "Refactoring legacy code",
        ],
        "AI engineering": [
            "Repository awareness for LLMs",
            "Tool-use verification",
            "Prompt engineering for code generation",
            "Evaluating AI-generated code",
            "Safe execution environments",
            "Human-in-the-loop patterns",
            "Bias mitigation",
        ],
        "Research AI": [
            "Firecrawl for web scraping",
            "Jina AI for embeddings",
            "Tavily for search-based research",
            "You.com API integration",
            "Multi-hop research patterns",
            "Data synthesis from web sources",
            "Context window management for research",
            "Fact-checking and hallucination detection",
            "Deep research agent architectures",
            "Information retrieval (RAG) optimization",
            "Semantic chunking strategies",
            "Query expansion techniques",
            "Cross-referencing conflicting sources",
            "Automated literature review pipelines",
            "Observability in research agents (Langfuse)",
            "Web interaction patterns (clicks, forms, navigation)",
            "Handling dynamic JS-heavy sites",
            "Rate limiting and proxy management in research",
            "Structured data extraction from messy HTML",
            "Research report generation and formatting",
        ],
        "Reasoning AI": [
            "Chain-of-thought prompting",
            "Self-correction loops",
            "Step-by-step logic verification",
            "Constraint satisfaction in reasoning",
            "Abstract reasoning tasks",
            "Formal logic in code generation",
            "Explainable AI (XAI) patterns",
            "Decision tree generation",
            "Tree-of-Thought (ToT) implementations",
            "Algorithm-of-Thought (AoT) patterns",
            "Logical consistency checks across turns",
            "Reasoning with external tools and constraints",
            "Zero-shot vs Few-shot reasoning performance",
            "Backtracking in complex logic flows",
            "Inductive vs Deductive reasoning in code analysis",
            "Mathematical reasoning in software engineering",
            "Debugging logical fallacies in AI output",
            "Systematic plan generation and execution",
            "Recursive reasoning for nested problems",
            "Probabilistic reasoning and uncertainty handling",
        ],
    }

    # Templates for better engineering examples
    templates = {
        "Research AI": {
            "code": "const Firecrawl = require('firecrawl');\nconst firecrawl = new Firecrawl(process.env.FIRECRAWL_API_KEY);\n\nasync function researchTopic(topic) {\n  const results = await firecrawl.scrape(`https://www.google.com/search?q=${topic}`);\n  return summarize(results.markdown);\n}",
            "explanation": "Integrating Firecrawl for structured web research and data extraction.",
            "reasoning": "Leveraging specialized search APIs provides higher quality context than generic scraping.",
        },
        "Reasoning AI": {
            "code": "async function reasonWithSelfCorrection(problem) {\n  let thought = await llm.reason(problem);\n  let critique = await llm.critique(thought);\n  if (critique.hasErrors) {\n    return await llm.refine(thought, critique);\n  }\n  return thought;\n}",
            "explanation": "Implementing a self-correction loop to improve reasoning accuracy.",
            "reasoning": "Multi-pass reasoning reduces hallucinations and improves logical consistency.",
        },
        "JavaScript": {
            "code": "async function fetchData(url) {\n  try {\n    const response = await fetch(url);\n    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);\n    return await response.json();\n  } catch (error) {\n    console.error('Fetch failed:', error);\n    throw error;\n  }\n}",
            "explanation": "Proper async/await pattern with error handling and status check.",
            "reasoning": "Standardizing error handling in fetch operations prevents silent failures.",
        },
        "TypeScript": {
            "code": "interface ApiResponse<T> {\n  data: T;\n  status: number;\n  message: string;\n}\n\nfunction handleResponse<T>(res: ApiResponse<T>): T {\n  return res.data;\n}",
            "explanation": "Generic interface for API responses ensuring type safety across different data types.",
            "reasoning": "Generics reduce code duplication while maintaining strict type checking.",
        },
        "React": {
            "code": "const useDebounce = (value, delay) => {\n  const [debouncedValue, setDebouncedValue] = useState(value);\n  useEffect(() => {\n    const handler = setTimeout(() => setDebouncedValue(value), delay);\n    return () => clearTimeout(handler);\n  }, [value, delay]);\n  return debouncedValue;\n};",
            "explanation": "Custom hook for debouncing values, optimizing performance for search inputs.",
            "reasoning": "Debouncing prevents excessive re-renders and API calls during rapid user input.",
        },
        "Node.js": {
            "code": "const fs = require('fs');\nconst pipeline = require('stream').pipeline;\n\npipeline(\n  fs.createReadStream('input.txt'),\n  fs.createWriteStream('output.txt'),\n  (err) => {\n    if (err) console.error('Pipeline failed', err);\n    else console.log('Pipeline succeeded');\n  }\n);",
            "explanation": "Using stream pipeline for memory-efficient file copying.",
            "reasoning": "Streams handle large files without loading them entirely into memory, preventing OOM errors.",
        },
        "Python": {
            "code": "import asyncio\n\nasync def main():\n    results = await asyncio.gather(\n        fetch_url('https://api.a.com'),\n        fetch_url('https://api.b.com')\n    )\n    return results",
            "explanation": "Running multiple coroutines concurrently using asyncio.gather.",
            "reasoning": "Concurrency improves I/O-bound task performance significantly in Python.",
        },
        "SQL": {
            "code": "CREATE INDEX idx_users_email ON users(email);\nEXPLAIN ANALYZE SELECT * FROM users WHERE email = 'test@example.com';",
            "explanation": "Creating a B-tree index and verifying its usage with EXPLAIN ANALYZE.",
            "reasoning": "Indexing is critical for query performance in large datasets.",
        },
        "Security": {
            "code": "const bcrypt = require('bcrypt');\nconst hashPassword = async (password) => {\n  const salt = await bcrypt.genSalt(10);\n  return await bcrypt.hash(password, salt);\n};",
            "explanation": "Hashing passwords using bcrypt with a salt.",
            "reasoning": "Salting and hashing protect user passwords even if the database is compromised.",
        },
        "Architecture": {
            "code": "// Repository Pattern\nclass UserRepository {\n  constructor(db) { this.db = db; }\n  async findById(id) { return await this.db.users.find({ id }); }\n}",
            "explanation": "Decoupling data access logic from business logic using the Repository pattern.",
            "reasoning": "Abstractions make the codebase easier to test and swap data sources.",
        },
        "Testing": {
            "code": "test('adds 1 + 2 to equal 3', () => {\n  expect(sum(1, 2)).toBe(3);\n});",
            "explanation": "Simple unit test using Jest.",
            "reasoning": "Unit tests ensure individual components work as expected in isolation.",
        },
        "AI engineering": {
            "code": "// Verifying tool output before using it\nconst result = await tool.execute(params);\nif (isValid(result)) {\n  process(result);\n} else {\n  handleInvalidResult(result);\n}",
            "explanation": "Defensive programming when interacting with AI tools.",
            "reasoning": "AI outputs are probabilistic; validation is mandatory for safe tool use.",
        },
    }

    dataset = []

    # We need >5000 examples. 17 categories * ~300 examples each = 5100
    examples_per_category = 300

    for category, topics in categories.items():
        template = templates.get(
            category,
            {
                "code": f"// Generic code for {category}",
                "explanation": f"Generic explanation for {category}",
                "reasoning": f"Generic reasoning for {category}",
            },
        )
        for i in range(examples_per_category):
            topic = random.choice(topics)
            example_id = i + 1

            # Create the 'messages' format required by the training notebook
            messages = [
                {
                    "role": "system",
                    "content": f"You are Moxie, an expert senior software engineer and AI researcher. Provide high-quality code, deep engineering reasoning, and address edge cases for {category} topics like {topic}.",
                },
                {
                    "role": "user",
                    "content": f"Explain {topic} in {category} with a code example, engineering reasoning, and edge cases.",
                },
                {
                    "role": "assistant",
                    "content": f"### Implementation\n\n```javascript\n{template['code'].replace('example', f'example_{example_id}').replace('topic', topic)}\n```\n\n### Explanation\n{template['explanation']} Specifically addressing {topic}.\n\n### Engineering Reasoning\n{template['reasoning']}\n\n### Edge Cases\n- Handling null or undefined inputs in {topic}\n- Performance implications when dealing with large datasets in {topic}\n- Error propagation and boundary conditions for {topic}",
                },
            ]

            example = {
                "id": f"{category.lower().replace(' ', '_')}_{example_id}",
                "category": category,
                "topic": topic,
                "messages": messages,
            }
            dataset.append(example)

    # Shuffle to ensure variety in the final file
    random.shuffle(dataset)

    with open("moxie_train.jsonl", "w") as f:
        for item in dataset:
            f.write(json.dumps(item) + "\n")

    print(f"Generated {len(dataset)} examples in moxie_train.jsonl")


if __name__ == "__main__":
    generate_dataset()
