# Security Policy

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, report them privately to the maintainers by email:

**<xuender@gmail.com>**

Please include as much of the following as possible:

- The affected version(s) and DSH version
- A description of the vulnerability and its impact
- Steps to reproduce (or a minimal proof of concept)
- Any suggested fix, if you have one

You can optionally encrypt your report with GPG — contact us first to arrange a key.

## What happens next

| Step | Target response time |
| --- | --- |
| Acknowledgment of your report | Within **48 hours** |
| Initial triage / severity assessment | Within **5 business days** |
| Fix released (critical/high) | As soon as a verified fix is ready |
| Coordinated disclosure | After a fix is released, unless you prefer otherwise |

We practice **coordinated disclosure**: we will work with you to agree on timing
before publishing details, and we will credit you (unless you prefer to stay
anonymous).

## Supported versions

`dsh-history` is an early-stage plugin (0.1.x). Security fixes are released on
the latest version only; older 0.x releases are not separately maintained.
Always run the newest release and watch the release notes.

## Scope

In scope: the browser bundle (`lib/client.js`), the plugin's interaction with
the DSH Web composer (input capture, history recording), and anything in this
repository.

Out of scope: the DSH host itself, third-party dependencies of DSH, and
vulnerabilities that require already-compromised host access. For DSH host
issues, please report them to the DSH project directly.
