// A first thing to ask a coding agent once NoClick is set up in it: one that uses an app the page connected and only
// reads, so trying it changes nothing. By the name `noclick connect` takes (`gmail`).
const TASKS: Record<string, string> = {
    gmail: 'Read today’s unread Gmail and list what needs a reply.',
    slack: 'Read my Slack mentions from today and list what needs an answer.',
    linear: 'List my open Linear issues, most urgent first.',
    github: 'List the GitHub pull requests waiting on my review.',
    notion: 'Find the Notion pages I edited this week and sum each up in a line.',
    google_sheets: 'Find my most recently edited Google Sheet and say what it tracks.',
    google_calendar: 'List what’s on my Google Calendar today and what to prepare for each.',
    google_drive: 'List the Google Drive files I changed this week.',
    outlook: 'Read today’s unread Outlook mail and list what needs a reply.',
    postgres: 'List the tables in my Postgres database and what each one holds.',
    hubspot: 'List my HubSpot deals closing this month.',
    salesforce: 'List my Salesforce opportunities closing this month.',
    jira: 'List my open Jira issues, most urgent first.',
    airtable: 'List my Airtable bases and what each one tracks.',
    discord: 'Read today’s messages in my Discord server and list what needs an answer.',
    telegram: 'Read my unread Telegram messages and list what needs a reply.',
    asana: 'List my Asana tasks due this week.',
    trello: 'List the cards on my Trello boards that are due this week.',
    stripe: 'Sum up this week’s Stripe payments.',
    shopify: 'List my Shopify orders from today.',
};

/** The first app of `apps` with a task of its own, else one that looks around the first app. */
export function firstTask(apps: readonly { integration: string; label: string }[]): string | null {
    const known = apps.find((app) => TASKS[app.integration]);
    if (known) return TASKS[known.integration];
    return apps.length ? `Show me what’s in my ${apps[0].label} account, without changing anything.` : null;
}
