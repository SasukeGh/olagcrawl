# OLAG SHS Exam Portal Scraper

A JavaScript asynchronous scraping utility designed to extract, parse, and format student academic records from the OLAG SHS portal. The script processes batch student IDs and generates a responsive, interactive, and printable HTML report of term-by-term exam data.

## Features

 Concurrent Fetching: Configurable request concurrency to speed up batch processing without overloading the server.
 Smart Parsing: Accurately extracts subject names, class scores, exam scores, total scores, and grades, complete with shift-logic to handle offset table columns.
 Metadata Extraction: Implements reliable fallbacks to capture Class Position, Aggregate, Total Raw Score, and Average Marks even when portal table rendering varies.
 Interactive HTML Report: 
   Auto-generates and downloads an interactive `.html` dashboard.
   Search/filter functionality by Student Name or ID.
   Expandable rows to view detailed term breakdowns.
 Print-Ready: Built-in print functionality to isolate and print individual student reports cleanly.
 Live Progress Overlay: Provides a real-time UI overlay tracking scraping progress, current ID, and success rates.

## Usage

This script is designed to be executed directly within the browser's Developer Tools Console while authenticated on the portal.

1. Log in and navigate to the OLAG SHS parent portal (e.g., `https://portal.olagshs.edu.gh/parent/home.php...`).
2. Open your browser's Developer Tools (usually `F12` or `Ctrl+Shift+I` / `Cmd+Option+I`).
3. Navigate to the Console tab.
4. Paste the entire contents of the scraper script into the console and press Enter.
5. Follow the sequential on-screen prompts to configure your scrape:
    Start ID: The first student ID to scan.
    End ID: The final student ID to scan.
    Concurrency : The number of simultaneous network requests. (Recommended: 5-10).
    Include detailed breakdown? (y/n): Whether to include full grade tables or just basic term availability.

Once completed, the script will automatically compile the data and trigger a download for `olag_exam_records_[START]-[END].html`.

## Known Issues

 Metadata Alignment: Class Position and Aggregate metadata may occasionally misalign or fail to parse if the portal's underlying HTML table structure changes unpredictably. The script uses regex fallbacks on the parent container to mitigate this.

## Version

 Current Version: 1.0.0

## Author

Kon Microsystems