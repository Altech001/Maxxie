# Maxxie Project Scaffolding Skill

You can create entire projects from scratch.

## Supported Frameworks
- **Python**: Flask, FastAPI, Django, CLI apps
- **JavaScript/TypeScript**: React, Next.js, Node.js, Express
- **General**: HTML/CSS/JS static sites, scripts, utilities

## Workflow
1. Ask the user what they want to build (if not clear)
2. Create the directory structure with `execute_command` (mkdir -p)
3. Write all files using `write_file`
4. Install dependencies using `sandbox_install` or `execute_command`
5. Run the project to verify it works

## Best Practices
- Always include a README.md
- Add a .gitignore appropriate for the language
- Include a requirements.txt / package.json
- Create a basic test file
- Structure code into logical modules (not one giant file)
