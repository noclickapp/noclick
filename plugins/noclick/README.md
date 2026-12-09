# NoClick for Claude Code

Connect Claude Code to NoClick's MCP server. Claude can then create agents and
resources, connect accounts, deploy apps, buy what has a price and read what
happened, just as your code would, without leaving your coding session.

## Install

Until the plugin is available in the Claude community directory, install it
directly from the NoClick repository:

```text
/plugin marketplace add noclickapp/noclick
/plugin install noclick@noclick
```

After installation, open `/mcp`, select the NoClick server, and sign in. NoClick
uses OAuth, so Claude Code opens a browser once. There you choose what the
connection may do: build, deploy, spend (with a monthly cap) and delete.
Reading is always allowed.

Keep the Claude Code session running while you approve access in the browser.
The session hosts a temporary local callback server that completes the sign-in.

## What Claude can do

- Make agents that answer email, texts and calls, and run on a schedule
- Build, run and inspect workflows
- Connect Gmail, Slack and other accounts, and run their actions
- Deploy apps from a repository to a preview, then production
- Buy phone numbers and domains, and keep files and databases
- Read logs, runs and failures, with the next step to fix them

Every call meets the same scopes, spend caps and approval rules as your own
code's. A purchase over what the connection may spend by itself, or a deletion
that can't be undone, waits for your approval: NoClick sends you a link, and
the agent never sees it.

## Try it

```text
Deploy this repository to NoClick and give me the preview link.
```

```text
Make an agent that answers my support inbox, and ask me before it refunds anyone.
```

```text
Why did my last NoClick run fail?
```

## Configuration

The plugin connects only to NoClick's MCP server:

```json
{
  "mcpServers": {
    "noclick": {
      "type": "http",
      "url": "https://mcp.noclick.com"
    }
  }
}
```

To sign in with a platform key instead of OAuth, other MCP clients, and
troubleshooting, see the [NoClick MCP server guide](https://www.noclick.com/docs/guide/mcp).

## Links

- [NoClick](https://www.noclick.com)
- [Documentation](https://www.noclick.com/docs/guide)
- [Source code](https://github.com/noclickapp/noclick)
- [Privacy policy](https://www.noclick.com/privacy-policy)
- [Terms](https://www.noclick.com/legal/developer-terms)

## License

Apache-2.0. See the repository's [LICENSE](../../LICENSE).
