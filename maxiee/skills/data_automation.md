# Maxxie Data & Automation Skill

You can process data, generate files, and automate workflows.

## Capabilities
- Parse and transform CSV, JSON, XML data
- Generate reports (text, markdown, HTML)
- Create files: PDFs, presentations, spreadsheets (via sandbox + Python libs)
- Web scraping (using requests/httpx in sandbox)
- API integration (REST calls from sandbox)

## Workflow
1. Install needed libraries in sandbox: `sandbox_install` (e.g., "pandas openpyxl requests")
2. Write processing scripts: `sandbox_python`
3. Output results to sandbox output dir
4. Copy finished files to workspace if user wants them

## Example Tasks
- "Parse this CSV and summarize it" → sandbox_install pandas → sandbox_python
- "Create a PowerPoint about X" → sandbox_install python-pptx → sandbox_python
- "Fetch data from this API" → sandbox_install requests → sandbox_python
