# 1. Installation

This tutorial installs Multi-MCP on your computer and starts it for the first time: the web app, its sandboxed browser
and the private coding sandbox. You need Docker, nothing else — no Deno, no Node.js. At the end you will have signed in
to the web app and connected an MCP client. Next: [2. Configuration](02-configuration.md).

## Step 1: Install Docker

| Your computer | Install                                                                                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows       | [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/). Start it once and wait until it says **Engine running**.                                               |
| macOS         | [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/). Start it once and wait until it says **Engine running**.                                                   |
| Linux         | [Docker Engine](https://docs.docker.com/engine/install/) with the **Compose** and **Buildx** plugins (`docker-compose-plugin`, `docker-buildx-plugin`), and your user allowed to use it. |

Multi-MCP needs about 3 GiB of free memory (the web app and its browsers 1.5 GiB, the coding sandbox 1 GiB) and about 5
GB of disk for the images. Exact requirements:
[Docker reference › Prerequisites](../reference/docker-reference.md#prerequisites).

## Step 2: Get Multi-MCP

Download the ZIP from the [GitHub page](https://github.com/TykoDev/Multi-MCP) (**Code › Download ZIP**) and unpack it,
or, with Git:

```sh
git clone https://github.com/TykoDev/Multi-MCP.git
cd Multi-MCP
```

## Step 3: Run the start script

Open the `Multi-MCP` folder and run:

| Your computer | Run                                                                                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows       | Double-click **`start.cmd`** (or right-click `start.ps1` › **Run with PowerShell**). If Windows warns about a downloaded file, choose **More info › Run anyway**. |
| macOS, Linux  | In a terminal, in the folder: `./start.sh` (or `sh start.sh`).                                                                                                    |

The script:

1. checks that Docker is installed and running (on Windows it offers to start Docker Desktop);
2. builds the two images on your computer: the first time downloads Chromium and takes several minutes;
3. creates your secrets in `secrets/` and your settings in `.env`, by running the project's `setup` command inside the
   image it just built, with no network (so you do not need Deno). **The first time, it prints the administrator
   password and an API key once, and waits: save both now**, for example in a password manager. Only their hashes are
   stored, so they cannot be shown again;
4. on Linux with AppArmor (Ubuntu, Debian), installs the coding sandbox's AppArmor profile, after asking for your
   password through `sudo`;
5. starts Multi-MCP, waits until it answers, and opens the web app (`TTK_PUBLIC_URL` from `.env`,
   <http://127.0.0.1:8787/> by default) in your browser; `./start.sh --no-browser` (Windows: `start.cmd -NoBrowser`)
   skips that.

Running the script again is always safe: it keeps your secrets, settings and data, and only rebuilds and restarts.

## Step 4: Sign in

Sign in as **`admin`** with the password the script printed; the account holds every scope. You land on **Sessions**. A
tour of every screen: [Using the web app](../guides/using-the-web-app.md).

Optionally, add a model provider (System › Agents › **Add provider**) to use the built-in agent and the SlopLord coding
agent ([how](../guides/coding-sandbox-and-agents.md#model-providers)).

## Step 5: Connect an MCP client

The MCP endpoint is `http://127.0.0.1:8787/mcp`, with the API key the script printed. For Claude Code:

```sh
claude mcp add --transport http multi-mcp http://127.0.0.1:8787/mcp --header "Authorization: Bearer ttk_<key>"
```

That key holds every scope the stack's features need: browser, live view, file share, memory, coding sandbox, agents and
A2UI. Ask your assistant to open a web page: it calls `browser_navigate`, and you can watch it in **Sessions › Live
View**. Other clients, stdio, and how to give each client its own key:
[Connecting clients](../guides/connecting-clients.md).

## Check that it is healthy

```sh
docker compose ps                          # both services say "healthy"
curl -s http://127.0.0.1:8787/healthz      # {"status":"ok","version":"0.2.0","sessions":0}
```

## Day to day

Run these in a terminal in the `Multi-MCP` folder.

| Goal                      | Do                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Stop                      | `docker compose down` (your data is kept)                                                                  |
| Start again               | the start script, or `docker compose up -d`                                                                |
| See whether it is healthy | `docker compose ps` (both services say `healthy`)                                                          |
| Update                    | `git pull` (or download the new ZIP over the folder, keeping `secrets/` and `.env`), then the start script |
| Read the logs             | `docker compose logs tykotech-mcp` (the web app), `docker compose logs sandbox`                            |
| Remove everything         | `docker compose down -v`: **deletes all data**; `secrets/` and `.env` stay                                 |

**Back up** `secrets/ttk_db_key` somewhere apart from Docker's data: it encrypts every secret stored in the database
([why](../../secrets/README.md#the-database-key)).

## If something goes wrong

| Message                                                     | What to do                                                                                                                                                                       |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Docker is installed but not running`                       | Start Docker Desktop (or `sudo systemctl start docker`), wait for it, run the script again.                                                                                      |
| `permission denied ... docker.sock` (Linux)                 | Your user may not use Docker yet: [post-install steps](https://docs.docker.com/engine/install/linux-postinstall/).                                                               |
| `port is already allocated`                                 | Something else uses port 8787. Stop it, or change the first `8787` under `ports:` in `docker-compose.yml` and the port in `TTK_PUBLIC_URL`.                                      |
| `unable to apply apparmor profile` (Linux)                  | The sandbox's AppArmor profile is missing: run the script again and enter your password at the `sudo` prompt.                                                                    |
| The web app did not answer within 3 minutes                 | `docker compose ps` and `docker compose logs tykotech-mcp` say why.                                                                                                              |
| `Docker still holds data from an earlier Multi-MCP install` | Its key (`secrets/ttk_db_key`) is gone. Put your old `secrets/` folder back, or delete the old data with `docker compose down -v` (cannot be undone), then run the script again. |
| Lost the administrator password or API key                  | Another administrator can reset it in the web app (**Users**, **API keys**); otherwise see [secrets/README.md](../../secrets/README.md#administrator-account).                   |

## Optional: one Docker container per coding workspace

For hosts that forbid unprivileged user namespaces, `docker-compose.sandbox-docker.yml` runs each coding workspace as
its own hardened container instead of a bubblewrap cage. **It gives the sandbox service the Docker socket, which is root
on the host.** Steps and settings are in the file itself and in
[Docker reference › Overlays](../reference/docker-reference.md#overlays).

## Running from source instead

Developers who want to change the code run it with Deno 2.9 directly (`deno task setup`, `deno task dev`):
[3. Local development](03-local-development.md).
