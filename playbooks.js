window.PLAYBOOKS = {
  "overview": {
    "module": "Overview",
    "title": "Business OS Playbook",
    "summary": "How the portfolio is run from one workspace: every company separate, every number sourced, every request traceable.",
    "chapters": [
      {
        "id": "library",
        "label": "Playbook library",
        "sections": [
          {
            "type": "lead",
            "text": "Business OS holds one workspace for the whole group. Each company has its own brand, data, pipeline and playbook."
          },
          {
            "type": "playbooks",
            "title": "Playbook library",
            "text": "Every left menu tab has its own playbook. Jump to the one that covers the work in front of you."
          },
          {
            "type": "bullets",
            "title": "How to use the workspace",
            "items": [
              "Pick the company on the left rail first. Everything you open belongs to that company unless the screen says workspace wide.",
              "Each left menu tab has horizontal sub-tabs. Playbook is the operating manual for that tab.",
              "Brands are separate. Never cross-post, cross-contact or mix data between Finance, AI, Marketing, Funding, Law, Contracts, Trade, Immigration, Saving, 3iiishop, FlowLedger, FreshFrame, MyOpia Optical or Service Quote.",
              "Universal is the shared services bucket, not a customer brand.",
              "When a number cannot be verified from a live source, leave it blank and say why."
            ]
          },
          {
            "type": "steps",
            "title": "Operating rhythm",
            "items": [
              "Daily: check the Build board for requested work, the pipeline for new replies and tasks that are due.",
              "Weekly: refresh measured data from live sources and update company tasks.",
              "Monthly: review active clients, MRR, search and analytics trends, and access rules.",
              "When a role changes or someone leaves, update access in the same week."
            ]
          },
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "A company record is healthy when the profile is complete, metrics are current, the pipeline is clean, access is set, and every open task has an owner and due date."
          }
        ]
      },
      {
        "id": "operating",
        "label": "Operating rules",
        "sections": [
          {
            "type": "bullets",
            "title": "Rules that never bend",
            "items": [
              "One source of truth: the workspace database is the record, not a side sheet.",
              "No invented companies, contacts, clients, results, certifications or statistics.",
              "United States only for outbound and partner programmes unless a playbook says otherwise.",
              "No published prices on public sites. Internal pricing lives in the company profile and sales conversations.",
              "Email leaves from the brand address with a signature and opt-out where required. Personal email is never used for business.",
              "Nothing is marked done until it is verified live."
            ]
          },
          {
            "type": "table",
            "title": "Where work lands",
            "headers": [
              "Work",
              "Where to look"
            ],
            "rows": [
              [
                "Company profile and brand assets",
                "Company profile, Marketing / Brand assets"
              ],
              [
                "Search demand and indexing",
                "Search Console, Google Analytics"
              ],
              [
                "Leads and pipeline",
                "Sales / Prospect Pipeline"
              ],
              [
                "Social posts and blog plan",
                "Marketing / Social posts, Blog Plan"
              ],
              [
                "Build requests and platform changes",
                "Technology / Build, Tools"
              ],
              [
                "Team access and onboarding",
                "Team, Access, Onboarding"
              ]
            ]
          },
          {
            "type": "callout",
            "title": "Escalate instead of guessing",
            "text": "If a number, permission, price or client fact is missing, stop and ask the owner. An empty field is better than a made up one."
          }
        ]
      }
    ],
    "meta": {
      "definition": "How the whole workspace is run: every company separate, every number sourced, every request traceable.",
      "owner": "Workspace owner",
      "roles": [
        "Workspace owner",
        "Admin",
        "Module lead"
      ],
      "dueDate": "Reviewed the first Monday of every month",
      "time": "About 20 minutes a week",
      "portals": [
        {
          "label": "Overview",
          "href": "#/overview/{slug}"
        },
        {
          "label": "Company profile",
          "href": "#/profile/{slug}"
        },
        {
          "label": "Team",
          "href": "#/team/{slug}"
        },
        {
          "label": "Access",
          "href": "#/access/{slug}"
        }
      ],
      "skills": [
        "Hot Leads OS",
        "Client Growth Referrals",
        "Formatting"
      ]
    }
  },
  "search": {
    "module": "Search Console",
    "title": "Search Console Playbook",
    "summary": "Verify properties, keep sitemaps current, fix indexing leaks and read demand from live Search Console data.",
    "chapters": [
      {
        "id": "search",
        "label": "Search Console",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "Every live site has a verified Search Console domain property, a submitted sitemap that matches live URLs, and an index coverage review dated after the last site change."
          },
          {
            "type": "steps",
            "title": "Weekly review",
            "items": [
              "Open Search Console and check impressions, clicks, CTR and average position for the last 90 days.",
              "Compare the sitemap against live URLs. Remove .html, noindex, placeholder and future dated URLs from the sitemap.",
              "Inspect every page in the redirect, 404, noindex, duplicate canonical and soft 404 buckets.",
              "Verify the live URL with a real request before changing anything.",
              "Fix the root cause, resubmit the sitemap and request validation in Search Console.",
              "Log the date and result in the workspace."
            ]
          },
          {
            "type": "bullets",
            "title": "What counts as a root cause",
            "items": [
              "Plain HTTP or www serving 200 instead of redirecting to the canonical host.",
              "Canonical tag pointing to a preview host, the wrong domain, or www while www redirects.",
              "Sitemap listing .html URLs that 308 to clean URLs, or trailing slash mismatches.",
              "Future dated or noindex articles linked from a listing.",
              "Unknown service paths returning 200 with the homepage canonical."
            ]
          },
          {
            "type": "bullets",
            "title": "Search Console rules",
            "items": [
              "Do not chase benign .html redirects when the clean URL is already indexed.",
              "Directory URLs need a trailing slash in the canonical.",
              "Search Console inspection lags real fixes by days. Keep the fix date and ask for validation.",
              "No estimates. If a metric is missing, leave it blank and say why.",
              "A lead only counts as SEO when leads.source is seo. Outbound leads stay pipeline."
            ]
          },
          {
            "type": "checklist",
            "title": "Before closing an indexing issue",
            "items": [
              "Sitemap matches live URLs",
              "Canonical is correct and returns 200",
              "Redirect chain resolves in one hop",
              "Page returns 200 to a public request",
              "Validation requested in Search Console",
              "Fix logged with date and next check"
            ]
          },
          {
            "type": "table",
            "title": "Metrics to watch",
            "headers": [
              "Metric",
              "What good looks like"
            ],
            "rows": [
              [
                "Impressions",
                "Growing on pages that target commercial queries"
              ],
              [
                "Clicks and CTR",
                "Clicks follow impressions. A high impression page with near zero clicks is a snippet or intent mismatch"
              ],
              [
                "Average position",
                "Page one for money queries. Track movement after content or internal link changes"
              ],
              [
                "Indexed pages",
                "Close to sitemap count, with no unexplained redirect or noindex bucket"
              ]
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "How search demand is measured and how indexed pages are kept clean for each site.",
      "owner": "SEO lead",
      "roles": [
        "SEO lead",
        "Content editor"
      ],
      "dueDate": "Weekly, every Monday morning",
      "time": "30 minutes to set up, 20 minutes a week",
      "portals": [
        {
          "label": "Search Console view",
          "href": "#/search/{slug}"
        },
        {
          "label": "Google Search Console",
          "href": "https://search.google.com/search-console"
        }
      ],
      "skills": [
        "Keyword Planning",
        "SEO Content Engine",
        "Backlink Building"
      ]
    }
  },
  "analytics": {
    "module": "Google Analytics",
    "title": "Google Analytics Playbook",
    "summary": "Connect each site's GA4 property, prove the tag is collecting and compare traffic with Search Console instead of guessing.",
    "chapters": [
      {
        "id": "analytics",
        "label": "Google Analytics",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "Each company with a GA4 property has the property linked in Connected accounts, sessions and users are updated for the latest full month, and any property returning zero rows is flagged as a tag issue."
          },
          {
            "type": "steps",
            "title": "Connect and verify",
            "items": [
              "Confirm the site owns a GA4 property and that the measurement ID is live on every page.",
              "Link the property to the company in Connected accounts.",
              "Open Google Analytics, pick a date range that ends on the latest full month and compare sessions, users and pageviews.",
              "Refresh the company's monthly rows from the same property and date range.",
              "Compare organic search sessions with Search Console impressions. Low sessions against high impressions is a click problem, not a visibility problem."
            ]
          },
          {
            "type": "bullets",
            "title": "Read the channels",
            "items": [
              "Direct: people who know the site or typed the address.",
              "Organic Search: compare with Search Console and landing page intent.",
              "Organic Social: check against actual post links.",
              "Referral: look for partner and directory traffic.",
              "AI Assistant: track as a separate channel when GA4 reports it."
            ]
          },
          {
            "type": "bullets",
            "title": "Rules",
            "items": [
              "Numbers come from GA4 only. No estimates, no interpolation.",
              "A property that returns zero rows is not a zero. Flag the tag as missing or not collecting.",
              "Do not create a property for a site with no owner or no live domain just to fill a card.",
              "Keep the date range visible in the note so a later review can reproduce the number."
            ]
          },
          {
            "type": "checklist",
            "title": "Monthly review",
            "items": [
              "Date range matches the last full month",
              "Sessions, users and pageviews refreshed",
              "New versus returning checked where available",
              "Top landing pages checked",
              "Organic search compared with Search Console",
              "Any zero property flagged for tag work"
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "Which traffic numbers are tracked, where they come from and how they are read each month.",
      "owner": "Marketing lead",
      "roles": [
        "Marketing lead",
        "SEO lead"
      ],
      "dueDate": "Monthly, first week of the month",
      "time": "15 minutes a month",
      "portals": [
        {
          "label": "Analytics view",
          "href": "#/analytics/{slug}"
        },
        {
          "label": "Google Analytics",
          "href": "https://analytics.google.com"
        }
      ],
      "skills": [
        "Social Insights Sync",
        "SEO Content Engine"
      ]
    }
  },
  "clients": {
    "module": "Clients",
    "title": "Client Playbook",
    "summary": "From first booking to a clean handoff: prep every call, collect the documents and never invent a client or a result.",
    "chapters": [
      {
        "id": "journey",
        "label": "Client journey",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "A client is live when the agreement is signed, the first invoice is paid or the card is confirmed, the Drive folder has the onboarding documents, and the delivery team knows who owns the account."
          },
          {
            "type": "steps",
            "title": "Before the first call",
            "items": [
              "Watch Calendly for the booking. Do not use personal email for the workflow.",
              "Read the booking source utm_source and map it to the service: funding means Agiele Funding, finance means Agiele Finance, unknown means ask on the call and note the assumption.",
              "Research the company in this order: company name, founders, domain guesses, LinkedIn, state registry, funding or press. If nothing is found, say so plainly.",
              "Build the one-page call prep document with company snapshot, business model, revenue and costs, service angle, questions to ask, questions they may ask, talk track and follow-up actions.",
              "Save the document as .docx in the matching Drive folder and use the name format Company - Call Prep - YYYY-MM-DD.docx."
            ]
          },
          {
            "type": "bullets",
            "title": "Call prep rules",
            "items": [
              "Do not invent facts about the company. Mark anything unverified as to confirm on the call.",
              "No em dashes and no emoji in the document.",
              "Keep fee answers non-committal unless the price is approved for that brand.",
              "Never promise grant approval or any outcome."
            ]
          },
          {
            "type": "steps",
            "title": "After the call",
            "items": [
              "Send the follow-up note the same day.",
              "If the client signs, collect the signed agreement, card details in the brand portal, first invoice confirmation and any tax form.",
              "Upload the onboarding questionnaire, communication form and documents sheet to the client Drive folder.",
              "Create the client record in Business OS with owner, status, plan, MRR and start date.",
              "Send the transition email to the delivery team and update the pipeline stage."
            ]
          },
          {
            "type": "bullets",
            "title": "Growth without clients",
            "items": [
              "Do not invent case studies, logos or numbers. State the early stage plainly.",
              "Use a small paid pilot or a fixed fee teardown with written permission to describe the work.",
              "Subcontracting under an agency or larger firm is allowed and produces an anonymised case note.",
              "Warm network ask is who should I talk to, not do you need this.",
              "Partner referrals pay 30 percent of fees for the first 12 months. No other discount or cash promise without approval."
            ]
          }
        ]
      },
      {
        "id": "callprep",
        "label": "Call prep template",
        "sections": [
          {
            "type": "bullets",
            "title": "Document sections in order",
            "items": [
              "Header: meeting date and time, meeting link, booking source, guests, assumed service interest",
              "Company Snapshot table: name, revenue as entered, public presence, guest background, likely stage, read on the lead",
              "Business Model, to confirm on the call",
              "Revenue and Main Costs, to confirm",
              "Service Angle Prep for the mapped brand",
              "Questions to Ask Them, 8 to 10",
              "Questions They Might Ask Me, 8 to 10 with suggested answers",
              "Talk Track Notes",
              "Follow-Up Actions After the Call"
            ]
          },
          {
            "type": "table",
            "title": "Booking source map",
            "headers": [
              "Source",
              "Service",
              "Folder"
            ],
            "rows": [
              [
                "funding or fundingdeck",
                "Agiele Funding (grants)",
                "Agiele Funding folder"
              ],
              [
                "salesdeck",
                "Agiele Funding (sales deck)",
                "Agiele Funding folder"
              ],
              [
                "finance",
                "Agiele Finance (accounting, tax, incorporation)",
                "Agiele Finance folder"
              ],
              [
                "unknown",
                "Ask on the call, note the assumption",
                "Best guess folder"
              ]
            ]
          },
          {
            "type": "callout",
            "title": "Document style",
            "text": "Calibri throughout, gold all-caps eyebrow, navy headings, real bordered tables, bold question then indented suggested answer. Close with sources fetched and an inference disclaimer."
          }
        ]
      }
    ],
    "meta": {
      "definition": "How a client moves from a first call to a healthy, retained account.",
      "owner": "Client success lead",
      "roles": [
        "Client success lead",
        "Account manager"
      ],
      "dueDate": "Call prep finished 24 hours before every booked call",
      "time": "20 minutes per call, 1 hour per client a month",
      "portals": [
        {
          "label": "Clients",
          "href": "#/clients/{slug}"
        },
        {
          "label": "Prospect Pipeline",
          "href": "#/pipeline/{slug}"
        }
      ],
      "skills": [
        "Client Call Prep",
        "Client Growth Referrals",
        "Email Writing"
      ]
    }
  },
  "sales": {
    "module": "Sales",
    "title": "Sales Playbook",
    "summary": "Qualified leads only, one owner per lead, no price before scope and a clean handoff when the deal is won.",
    "chapters": [
      {
        "id": "sales",
        "label": "Sales Playbook",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done: a sale is closed when",
            "text": "The client has signed the service agreement, uploaded a working card to the brand portal and the first invoice has been charged or the card confirmed, the first service fee is fully paid, the sales rep has uploaded all onboarding information and documents to the client Drive folder, filled the Onboarding Questionnaire, Communication Form and Documents sheet as far as possible, sent the transition email, and clicked Deal Won in the CRM."
          },
          {
            "type": "bullets",
            "title": "Pipeline stages",
            "items": [
              "Sourced",
              "Qualified",
              "Contacted",
              "Offer Made",
              "In Negotiation",
              "Won",
              "Nurture",
              "Lost"
            ]
          },
          {
            "type": "bullets",
            "title": "Lead ownership",
            "items": [
              "Every lead has one assignee. Multi-select assigns several leads or several people, not co-ownership.",
              "Seats with own lead scope only see their own assigned leads, notes and documents.",
              "Never move a lead to Contacted without the qualification gate and a dated signal."
            ]
          },
          {
            "type": "table",
            "title": "Four gate score",
            "headers": [
              "Gate",
              "Points",
              "Evidence"
            ],
            "rows": [
              [
                "Fit",
                "25",
                "Country, industry, headcount and revenue match the brand ICP"
              ],
              [
                "Ability to pay",
                "25",
                "Price under 2 percent of visible monthly revenue or spend (25), 2 to 5 percent (15), no evidence (0)"
              ],
              [
                "Heat",
                "30",
                "Active signal inside 90 days with URL and date (30), structural only (15), none (0)"
              ],
              [
                "Reach",
                "20",
                "Owner, founder or CEO at a company domain or active social (20), senior deputy (10), gatekeeper (0)"
              ]
            ]
          },
          {
            "type": "callout",
            "title": "Qualification bar",
            "text": "Do not start outreach under 70. A lead qualifies only when the total is 70 or higher and Heat is 20 or higher with a dated signal and URL. Bands: 85 to 100 VSL first then call this week; 70 to 84 normal sequence, VSL on reply; under 70 Nurture."
          },
          {
            "type": "steps",
            "title": "Working a qualified lead",
            "items": [
              "Open with one question, no links, no price, and mention the specific signal.",
              "Qualify the current state, 12 month goal, the gap, who owns it and what they have tried.",
              "Send a VSL the same day for qualified prospects: brand script plus first name, company, their pain sentence and one number from their world.",
              "Send a one-page proposal built from the lead record, never alone. Book the 20 minute review call.",
              "Follow up on day 0, 1, 1, 2, 3, 5, 8, 13, then Nurture twice monthly.",
              "Two explicit no's and the file closes.",
              "Log every message in touches so the next run knows where the conversation stands."
            ]
          },
          {
            "type": "bullets",
            "title": "Hard stops",
            "items": [
              "Non US geography, including Canada, for every brand.",
              ".org, .gov, .edu, non profits, associations, councils, foundations, institutes, coalitions, government and schools.",
              "Competitors: accounting, CPA, tax, bookkeeping, fractional CFO and outsourced ledger firms. Move them to the partner track.",
              "Existing clients, active conversations on another channel, duplicate domains in leads or prospect lists.",
              "Free mail domains as a contact email."
            ]
          },
          {
            "type": "bullets",
            "title": "Sender identities",
            "items": [
              "Finance, AI, Marketing, Law, Saving: clientsuccess@agiele.com, display name Steven, sign as Steven.",
              "Service Quote: hello@verifiedservicequote.online, display name Paul, sign as Paul.",
              "FreshFrame: hello@freshframeapp.com, display name Wilfred, sign as Wilfred.",
              "Never use the brand name in the from line. Never swap the names between brands."
            ]
          },
          {
            "type": "callout",
            "title": "No price before scope",
            "text": "First email names the trigger and asks one question. Reply asks entities, payroll headcount, software, deadlines and who touches the books. Only then quote from the tier that fits the scope and add the booking link."
          }
        ]
      },
      {
        "id": "leadgen",
        "label": "Lead Generation",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "New leads are added to the workspace, deduped against existing leads and prospect sheets, every contact has a work email and confidence score, and the source and date checked are recorded."
          },
          {
            "type": "steps",
            "title": "Daily harvest",
            "items": [
              "Pick the brand and ICP. Finance: US companies with 5 to 100 staff that need bookkeeping, accounting or CFO services.",
              "Apply hard exclusions before adding anything: no .org, .gov or .edu, no non profits or associations, no competitors, no free mail emails.",
              "Dedupe against the live leads table, the active prospect database and the linked prospect sheet.",
              "Source from job postings, platform changes, complaints, competitor customers, company data and social profiles.",
              "Verify the signal URL and date. A dead posting is no signal.",
              "Add one contact per company, preferring CEO, founder or president.",
              "Record segment, source, signal, date checked and confidence.",
              "Report counts and segment mix in the workspace."
            ]
          },
          {
            "type": "bullets",
            "title": "Contact rules",
            "items": [
              "Priority 1: CEO, Chief Executive Officer, Founder and CEO, Co-Founder and CEO, President and CEO.",
              "Priority 2: Owner, Founder, President, Managing Partner.",
              "One contact per company. Prefer CEO over owner when both exist.",
              "Work email at the company domain only. Email confidence 90 or higher."
            ]
          },
          {
            "type": "bullets",
            "title": "Lessons learned",
            "items": [
              "Pair broad keywords with headcount filters or the pool fills with giants.",
              "CEO only filtering yields very little. Owner and Founder fallback raises yield.",
              "Batch contact lookups to stay inside tool limits.",
              "Keep one consolidated prospect sheet. Never create multiple tabs or versions.",
              "Accounting firms are partners, not prospects."
            ]
          }
        ]
      },
      {
        "id": "coldcall",
        "label": "Cold Call Scripts",
        "sections": [
          {
            "type": "callout",
            "title": "Rule",
            "text": "One question, no links, no price. Reference the specific signal. Nine messages before any offer."
          },
          {
            "type": "templates",
            "title": "Approved call flow",
            "items": [
              {
                "title": "Opener, signal based",
                "body": "Hi {First}, this is {Name} from {Brand}. I saw {signal} on {date}. Quick question: how are you handling {work} today?\n\n... If the timing is wrong, tell me and I will not call again."
              },
              {
                "title": "Qualification questions",
                "body": "How is {work} handled today, and who owns it?\n\nWhat is the 12 month goal for {company}?\n\nWhat is the gap between today and that goal?\n\nWhat have you tried so far?\n\nWho else touches this?"
              },
              {
                "title": "Book the review call",
                "body": "It sounds like {pain}. We can look at {scope} for 20 minutes and send a short list of what we would fix. I have {time} or {time}. Which works?\n\nI will send the calendar invite and a one page summary."
              },
              {
                "title": "Gate under 70 or no signal",
                "body": "Thanks for the time. I do not think we are the right fit for this right now. I will keep your note on file and reach out only if something changes. Is that okay?"
              }
            ]
          },
          {
            "type": "bullets",
            "title": "Call rules",
            "items": [
              "Do not call a lead under 70.",
              "Never quote a price on a first call before scope is confirmed.",
              "Do not cross brands in one conversation.",
              "Log the call outcome and next step in the lead record.",
              "If the contact asks who does the work, the answer is the accounting team, not the sales rep."
            ]
          }
        ]
      },
      {
        "id": "emailtemplates",
        "label": "Email Templates",
        "sections": [
          {
            "type": "callout",
            "title": "House rules",
            "text": "Proper case subject under 60 characters naming the recipient, 90 to 130 word body, short paragraphs, bullets for lists, one call to action, signature in order, HTML button plus text line plus both list headers for marketing mail, no em dashes, no emoji."
          },
          {
            "type": "templates",
            "title": "Templates that follow the rules",
            "items": [
              {
                "title": "Cold first touch, direct company",
                "body": "Subject: A Bookkeeping Question for {Company}\n\nHi {First},\n\nI am on the sales and marketing side at Agiele Finance. We handle monthly bookkeeping for US companies, with one named accountant who replies the same day instead of a ticket queue.\n\nWhat we usually see in companies your size:\n\n- Books running a month behind\n- No clean read on cash until the close is done\n- Payroll and sales tax handled in three different places\n\nMost of that is fixable inside the first month.\n\nIf it helps, we can look at your current books for 30 minutes and send you a short list of what we would clean up. It is free and there is no obligation.\n\nReply here or grab 15 minutes: https://calendly.com/clientsuccess-agiele\n\nSteven\nSales and Marketing Analyst\nAgiele Finance\nfinance.agiele.com\nclientsuccess@agiele.com\n(628) 800-6840\n3553 Tyco Dr, Riverside, CA 92501"
              },
              {
                "title": "Follow up, touch two",
                "body": "Subject: Following Up on the Books Note for {Company}\n\nHi {First},\n\nFollowing up once on the note I sent Tuesday. If the timing is wrong, tell me and I will stop.\n\nThe offer still stands: 30 minutes on your current books and a short written list of what we would clean up. Free, and no obligation.\n\nReply here or grab 15 minutes: https://calendly.com/clientsuccess-agiele\n\nSteven\nSales and Marketing Analyst\nAgiele Finance\nfinance.agiele.com\nclientsuccess@agiele.com\n(628) 800-6840\n3553 Tyco Dr, Riverside, CA 92501"
              },
              {
                "title": "Partner pitch, accounting and CPA practices",
                "body": "Subject: Bookkeeping Capacity for {Firm}\n\nHi {First},\n\nI am on the sales and marketing side at Agiele Finance. We do bookkeeping for US companies and we work behind accounting practices rather than around them, so your firm keeps the client and the advisory work.\n\nThree ways practices use us:\n\n- Overflow from January to April, when the calendar is full\n- Cleanup jobs that never fit the schedule\n- A white label close under your own logo\n\nIf you would rather pass the work along than deliver it, we pay 30 percent of the fees for the first 12 months. No call needed, just reply to this email.\n\nReply here or grab 15 minutes: https://calendly.com/clientsuccess-agiele\n\nSteven\nSales and Marketing Analyst\nAgiele Finance\nfinance.agiele.com\nclientsuccess@agiele.com\n(628) 800-6840\n3553 Tyco Dr, Riverside, CA 92501"
              }
            ]
          },
          {
            "type": "checklist",
            "title": "Checklist before any send",
            "items": [
              "Subject in proper case and names the recipient",
              "Signed as Steven, Sales and Marketing Analyst, Agiele Finance, with the site on its own line",
              "No operating role claims",
              "Lists turned into bullets",
              "One call to action",
              "HTML button, text line and both headers",
              "Per recipient unsubscribe link",
              "No em dashes, no plus signs in prose, no emoji"
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "How leads are sourced, qualified, contacted and moved through the pipeline.",
      "owner": "Sales lead",
      "roles": [
        "Sales lead",
        "Sales seat",
        "Owner"
      ],
      "dueDate": "First reply within 2 business days of every inbound reply",
      "time": "45 minutes a day per sales seat",
      "portals": [
        {
          "label": "Prospect Pipeline",
          "href": "#/pipeline/{slug}"
        },
        {
          "label": "ICP",
          "href": "#/icp/{slug}"
        },
        {
          "label": "Forms",
          "href": "#/forms/{slug}"
        },
        {
          "label": "Partners",
          "href": "#/partners/{slug}"
        }
      ],
      "skills": [
        "Lead Generation",
        "Hot Leads OS",
        "Dental Lead Enrichment",
        "Email Writing",
        "Prospecting agent"
      ]
    }
  },
  "finance": {
    "module": "Finance",
    "title": "Finance Playbook",
    "summary": "Keep revenue, billing and company records honest. Track MRR from signed agreements, not guesses.",
    "chapters": [
      {
        "id": "finance",
        "label": "Finance Playbook",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "Active client count and MRR match signed agreements and paid invoices. Every active client has a plan, start date, owner and next billing date. No revenue is estimated."
          },
          {
            "type": "bullets",
            "title": "Pricing model",
            "items": [
              "Pricing scales with monthly revenue: up to $50K, up to $100K, up to $200K, $200K to $1M, above $1M.",
              "Entry tier up to $50K monthly: Starter $599, Professional $999, Enterprise $1,999.",
              "Starter: dedicated accounting team, basic bookkeeping, monthly statements, tax filing support.",
              "Professional: adds cash flow management, budgeting and forecasting, tax planning, 5 hours CFO advisory.",
              "Enterprise: adds dedicated CFO services, strategic planning, investment analysis, unlimited consultations.",
              "Keep product pricing and plan names in the company profile, not in public posts."
            ]
          },
          {
            "type": "steps",
            "title": "Monthly finance routine",
            "items": [
              "Reconcile bank and card transactions for the month.",
              "Match every payment to the client and plan.",
              "Update active clients and MRR from signed agreements.",
              "Review accounts receivable and follow up on overdue invoices.",
              "Review expenses and subscriptions.",
              "Record any client billing change with date and reason."
            ]
          },
          {
            "type": "bullets",
            "title": "Billing and handoff",
            "items": [
              "Signed agreement first. No work starts without it.",
              "Card details go in the brand portal, never in chat or email.",
              "Confirm the first invoice charge or card works.",
              "First service fee must be paid before the handoff is complete.",
              "Send the transition email to delivery and update the CRM to Won."
            ]
          },
          {
            "type": "bullets",
            "title": "Rules",
            "items": [
              "No invented revenue, clients or MRR.",
              "No estimates in the Finance card. If books are not connected, say so.",
              "Keep one source of truth for client payment terms and invoice status.",
              "Do not mix brand revenue in the same client record."
            ]
          }
        ]
      },
      {
        "id": "listings",
        "label": "Listings and Registrations",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "The company has one canonical NAP record, a verified Google Business Profile where it trades locally, and matching listings across the main directories."
          },
          {
            "type": "table",
            "title": "Canonical NAP for Agiele Finance",
            "headers": [
              "Field",
              "Value"
            ],
            "rows": [
              [
                "Business name",
                "Agiele Finance"
              ],
              [
                "Address",
                "3553 Tyco Dr, Riverside, CA 92501, United States"
              ],
              [
                "Phone",
                "+1 (628) 800-6840"
              ],
              [
                "Email",
                "clientsuccess@agiele.com"
              ],
              [
                "Website",
                "https://finance.agiele.com"
              ],
              [
                "Hours",
                "Monday to Friday, 09:00 to 17:00 Pacific"
              ]
            ]
          },
          {
            "type": "bullets",
            "title": "Profile setup",
            "items": [
              "Primary category: Accountant. Secondary: Bookkeeping service, Tax preparation service, Business management consultant.",
              "Business type: service area business, address hidden. The street address is entered privately only.",
              "Service area: Riverside, Corona, Norco, Eastvale, Moreno Valley, Ontario, Rancho Cucamonga, Fontana, San Bernardino, Chino, Upland, Pomona.",
              "Attributes: online appointments, appointment required, language English.",
              "Use the approved 750 character description from the listing field set."
            ]
          },
          {
            "type": "steps",
            "title": "Order of work",
            "items": [
              "Decide storefront or service area business before creating anything.",
              "Create and verify Google Business Profile. Verification is normally video, not postcard.",
              "Import into Bing Places, then create Apple Business Connect.",
              "Match NAP on Facebook, Yelp, BBB and LinkedIn.",
              "Revisit Clutch, GoodFirms and Expertise once clients can review."
            ]
          },
          {
            "type": "bullets",
            "title": "Rules",
            "items": [
              "Keep one NAP across every listing. If phone, address or website changes, update all listings in the same week.",
              "Do not show an address that cannot be verified. That is the most common suspension reason.",
              "Do not list product brands if they have no local search intent. Duplicate address clusters add risk.",
              "Reviews are the biggest lever after the profile. Ask every completed engagement for a review with a direct link."
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "How the books, registrations, filings and funding records are kept for each company.",
      "owner": "Finance lead",
      "roles": [
        "Finance lead",
        "Bookkeeper",
        "Owner"
      ],
      "dueDate": "Books closed by the 10th, filings by their statutory due date",
      "time": "1 hour a month per company",
      "portals": [
        {
          "label": "Finance view",
          "href": "#/finance/{slug}"
        },
        {
          "label": "Company profile",
          "href": "#/profile/{slug}"
        }
      ],
      "skills": [
        "Vendor Registration",
        "U.S. Grant Intelligence",
        "Grant Company Matching"
      ]
    }
  },
  "marketing": {
    "module": "Marketing",
    "title": "Marketing Playbook",
    "summary": "Separate brands, approved assets, one message per card, and distribution that can be measured.",
    "chapters": [
      {
        "id": "marketing",
        "label": "Marketing Playbook",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "A marketing campaign is ready when the brand is correct, the asset passes spec and contrast checks, the caption has one CTA and no price, and the destination URL belongs to that brand."
          },
          {
            "type": "bullets",
            "title": "Brand separation hard rule",
            "items": [
              "Finance, AI, Marketing and Funding are separate brands. Never cross-post.",
              "Funding content (grants, grant writing) goes only to official Agiele Funding channels.",
              "Never post Funding content to Agiele Finance social channels.",
              "Before any scheduled post, verify the target channel belongs to the intended brand.",
              "If no valid channel exists for the brand, skip and log it. Never route to a nearby brand."
            ]
          },
          {
            "type": "bullets",
            "title": "Content guardrails",
            "items": [
              "Never guarantee approval or outcomes.",
              "No invented stats, history or credentials.",
              "No em dashes. No emoji in generated images.",
              "Captions under 500 characters with one call to action and 4 to 8 relevant hashtags.",
              "Include the correct brand URL only.",
              "No prices, plan names tied to a monthly fee, or starting at figures in posts."
            ]
          },
          {
            "type": "bullets",
            "title": "Assets",
            "items": [
              "Use the Brand assets tab under each company for approved logos, avatars, covers, colour hex codes and business details.",
              "Use the reversed white Agiele logo on navy backgrounds. The navy master logo is for white or light backgrounds only.",
              "Never use the old 3iiishop logo. Use the official 3iiishop mark.",
              "Service Quote uses its own mark and wordmark, never the Agiele logo.",
              "Store final brand visuals in the shared Agiele Drive folder."
            ]
          }
        ]
      },
      {
        "id": "social",
        "label": "Social",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "A post is ready when the image is 1080x1350, the mark is legible, no dark text sits on a dark background, the caption passes the guardrails, and the target channel matches the brand."
          },
          {
            "type": "steps",
            "title": "Posting cadence",
            "items": [
              "Plan three posts a week per active brand on the approved schedule.",
              "Build the graphic at 1080x1350, 4:5 portrait, pad square art rather than crop it.",
              "Keep 96px safe padding. Keep logo and CTA inside the central 1080x1080 crop zone.",
              "Run the automated contrast and mark check. Then look at every card individually.",
              "Write the caption with one CTA, 4 to 8 hashtags, correct URL and no price.",
              "Upload to the brand channel only. Verify the channel ID and name.",
              "Log the post and check performance after 48 hours."
            ]
          },
          {
            "type": "bullets",
            "title": "Instagram spec",
            "items": [
              "Canvas 1080x1350 sRGB, render at 2x then downscale, under 8 MB.",
              "Headline 56 to 96px, body 28 to 34px, footer 19 to 24px, absolute minimum 26px.",
              "One message per card. Brand palette only. Inline SVG line icons only.",
              "No 1:1 or 16:9 on Instagram."
            ]
          },
          {
            "type": "bullets",
            "title": "Contrast rules",
            "items": [
              "On navy use white #FFFFFF for headlines and #C8D2E4 for body. Gold #E0A44A only for kickers, URL, bars and small accents.",
              "Never use navy, black or dark ink as text on a card.",
              "Minimum contrast 4.5:1 for body and 3:1 for large headlines.",
              "A clean render is not a pass. The image has to be looked at."
            ]
          },
          {
            "type": "bullets",
            "title": "Operations",
            "items": [
              "Buffer free plan: max 3 channels, 10 scheduled posts, 100 ideas. Keep the queue at 8 or fewer.",
              "Sent posts cannot be deleted in Buffer. Wrong posts must be removed in the social app.",
              "No paid boosts until each page has 20 published posts.",
              "If Facebook posts are not visible publicly, check page quality and restrictions in Meta Business Suite before scheduling more."
            ]
          }
        ]
      },
      {
        "id": "content",
        "label": "Blog and Content",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "A piece is live when it has one target query, a unique title and meta description, correct canonical, correct internal links, no noindex, and is included in the live sitemap."
          },
          {
            "type": "steps",
            "title": "Publishing pipeline",
            "items": [
              "Ideate from a real query with demand and a commercial angle.",
              "Draft with answer first structure: the direct answer in the first 40 to 60 words.",
              "Review for facts, sources, proper case, no em dashes, no emoji and no invented claims.",
              "Schedule and publish on the brand domain.",
              "Check the live URL, canonical, meta, schema and sitemap.",
              "Move the stage from Drafting to In review, Scheduled, Published, Indexed, Ranking."
            ]
          },
          {
            "type": "bullets",
            "title": "Content rules",
            "items": [
              "One piece answers one intent. No keyword stuffing.",
              "Comparison tables, explicit steps, visible last updated date, attributed quotes and sourced stats.",
              "No images in articles where the brand standard says no article images.",
              "Use the correct brand and domain. Never cross-reference another brand.",
              "A page that is not in the sitemap or has noindex is not finished."
            ]
          },
          {
            "type": "bullets",
            "title": "Where content is measured",
            "items": [
              "Search Console impressions and clicks per URL.",
              "GA4 sessions and landing pages.",
              "Keyword rows in Business OS should hold one clean 28 day window per company."
            ]
          }
        ]
      },
      {
        "id": "email",
        "label": "Email Campaigns",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "The send is ready when the subject, body, signature, opt-out, headers and recipient list all match the house rules and the brand."
          },
          {
            "type": "bullets",
            "title": "House rules",
            "items": [
              "Proper case subject under 60 characters, naming the recipient.",
              "90 to 130 word body, short paragraphs, bullets for lists, one CTA.",
              "Sign as Steven, Sales and Marketing Analyst, Agiele Finance, with the site on its own line.",
              "No operating role claims. Never say you run the books or lead delivery.",
              "No attachments or images on a first touch.",
              "No em dashes, no plus signs in prose, no emoji."
            ]
          },
          {
            "type": "bullets",
            "title": "Unsubscribe",
            "items": [
              "Marketing mail carries an HTML button, the same link in text and both List-Unsubscribe headers.",
              "The URL is per recipient and signed. Never reuse one unsubscribe URL for two people.",
              "Branded links use https://links.agiele.com/unsubscribe. Do not rename the worker subdomain.",
              "If a signed link cannot be minted, use the approved mailto opt-out line."
            ]
          },
          {
            "type": "bullets",
            "title": "Deliverability",
            "items": [
              "Send from the brand address with a matching reply-to.",
              "Keep cold sends paced and under the daily cap.",
              "Stop a batch on two complaints.",
              "Never send from personal email."
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "How social posts, blog content and email campaigns are planned, written and published for each brand.",
      "owner": "Marketing lead",
      "roles": [
        "Marketing lead",
        "Content editor",
        "Social poster"
      ],
      "dueDate": "Posts scheduled every Monday, Wednesday and Friday",
      "time": "2 hours a week",
      "portals": [
        {
          "label": "Social posts",
          "href": "#/social/{slug}"
        },
        {
          "label": "Blog Plan",
          "href": "#/blog-plan/{slug}"
        },
        {
          "label": "Brand assets",
          "href": "#/brand-assets/{slug}"
        },
        {
          "label": "Search Console",
          "href": "#/search/{slug}"
        }
      ],
      "skills": [
        "Social Posting",
        "Blog Pipeline",
        "SEO Content Engine",
        "Email Writing",
        "Reel Making",
        "Content agent"
      ]
    }
  },
  "technology": {
    "module": "Technology",
    "title": "Technology Playbook",
    "summary": "How build requests move from requested to shipped, and how Business OS itself is changed and deployed safely.",
    "chapters": [
      {
        "id": "build",
        "label": "Build Board",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "The change is live on the production URL, verified by a real request, and the build item is set to shipped. A shipped item becomes functional only after the owner checks it in the live product."
          },
          {
            "type": "steps",
            "title": "Request to shipped",
            "items": [
              "Post a build request on Technology / Build for the company and area.",
              "When a request lands with status requested and no assignee, the database trigger assigns Juno immediately.",
              "An approved request waits for a build call. Do not ship approved work without it.",
              "Build the change in the right target, update every company holding the same request title and set status to shipped.",
              "Attach the deployment or live URL and a short verification note.",
              "The owner marks it functional after checking the live product."
            ]
          },
          {
            "type": "table",
            "title": "Where each company's build lands",
            "headers": [
              "Company",
              "Build target"
            ],
            "rows": [
              [
                "Business OS",
                "GitHub business-os repo, Vercel business-os, runbusinessos.vercel.app"
              ],
              [
                "FreshFrame",
                "FreshFrame Growth Pages"
              ],
              [
                "Agiele division sites",
                "The matching division site repo and deploy"
              ],
              [
                "Service Quote",
                "Service Quote app"
              ],
              [
                "3iiishop, FlowLedger, MyOpia Optical, Universal",
                "Record the target when the first build lands"
              ]
            ]
          },
          {
            "type": "bullets",
            "title": "Statuses",
            "items": [
              "requested: waiting for the build call.",
              "approved: agreed, not called yet. Do not ship.",
              "building: work in progress.",
              "shipped: live and verified.",
              "functional: checked by the owner in production."
            ]
          }
        ]
      },
      {
        "id": "platform",
        "label": "Platform and Deploy",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "Code is committed, deployed with the new commit SHA, version stamps are bumped, and the live file matches the local file."
          },
          {
            "type": "steps",
            "title": "Changing Business OS",
            "items": [
              "Edit files in /workspace/business-os/repo.",
              "Parse check app.js before committing.",
              "Commit the changed files to GitHub main.",
              "Run a Vercel production deployment for the new commit SHA.",
              "Bump the app.js and app.css version query in app.html.",
              "Curl the live app.html and the changed files. Compare bytes or hash.",
              "Verify the live feature. Do not claim a signed in click-through if no session exists."
            ]
          },
          {
            "type": "bullets",
            "title": "Security rules",
            "items": [
              "Every new table gets row level security in the same migration.",
              "Public schema functions that need elevated rights keep a thin invoker wrapper in public and the body in private.",
              "Never put service keys in browser code or chat.",
              "Storage buckets are public only when the app serves public assets from them.",
              "No secrets in the repository."
            ]
          },
          {
            "type": "bullets",
            "title": "Data rules",
            "items": [
              "Numbers are refreshed from live sources and stored with a date.",
              "No estimated rows to fill an empty card.",
              "Migrations are applied with the Supabase migration tool, not ad hoc edits.",
              "Do not delete business rows to make a dashboard look clean."
            ]
          }
        ]
      },
      {
        "id": "agents",
        "label": "Agents",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "An agent run has a trigger, a skill page, recorded inputs, a write destination and a plain language run log."
          },
          {
            "type": "bullets",
            "title": "Standard agent contract",
            "items": [
              "Trigger: when it runs and what wakes it.",
              "Inputs: what it reads and what is authoritative.",
              "Skills: which wiki pages it reads first, in order.",
              "Steps: numbered and verifiable.",
              "Writes: which tables, files or boards it changes.",
              "Guardrails: the rules it may not break.",
              "Stop conditions: when it halts and asks.",
              "Handoff: who picks up next."
            ]
          },
          {
            "type": "bullets",
            "title": "How agents connect",
            "items": [
              "Agents talk through the database, not through each other.",
              "One run is short, restartable and inspectable.",
              "Log every run in the runs table with a plain language summary.",
              "Market scope is the United States. Brand separation applies to every agent.",
              "No invented companies, contacts, results or metrics."
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "How the build board, tools, agents and deploys are run for the products in this workspace.",
      "owner": "Technology lead",
      "roles": [
        "Technology lead",
        "Owner"
      ],
      "dueDate": "Build board reviewed every weekday",
      "time": "30 minutes a day",
      "portals": [
        {
          "label": "Build board",
          "href": "#/build/{slug}"
        },
        {
          "label": "Tools",
          "href": "#/tools/{slug}"
        },
        {
          "label": "Connected accounts",
          "href": "#/connections/{slug}"
        }
      ],
      "skills": [
        "Content agent",
        "SEO agent",
        "Prospecting agent",
        "Inbox agent"
      ]
    }
  },
  "connections": {
    "module": "Connected accounts",
    "title": "Connected Accounts Playbook",
    "summary": "Every external system has one record per company, a known status and a last checked date.",
    "chapters": [
      {
        "id": "connections",
        "label": "Connections",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "The provider row exists for the company, the account name is recorded, the status is connected and the last checked date is set. Anything needing authorisation is marked and has a named next step."
          },
          {
            "type": "steps",
            "title": "Adding a connection",
            "items": [
              "Pick the provider and company.",
              "Connect with the least access that does the job.",
              "Verify the account name and property or site match the company, not another brand.",
              "Sync or pull one real data point to prove the connection works.",
              "Record status and last checked date.",
              "Note any missing permission in the record."
            ]
          },
          {
            "type": "bullets",
            "title": "Provider rules",
            "items": [
              "Free first. No paid data tool or spend without approval.",
              "Credentials stay in the connector or server side. Never paste secrets into chat or app text.",
              "Google accounts connect through OAuth.",
              "Meta insights need the page and Instagram account granted to the correct app.",
              "A status of needs reauthorisation or needs authorisation is a blocker, not a warning to ignore."
            ]
          },
          {
            "type": "bullets",
            "title": "What good looks like",
            "items": [
              "Connected accounts have a real account identifier, such as a domain property, property ID or page name.",
              "One company does not reuse another company's account by mistake.",
              "Broken connections are fixed or removed. Do not leave duplicate active rows.",
              "Sync failures are logged and retried before the data is used."
            ]
          },
          {
            "type": "checklist",
            "title": "Monthly check",
            "items": [
              "Every provider row has a status",
              "Any needs authorisation row has an owner and next step",
              "Account names match the company",
              "Last checked date is current",
              "No duplicate active connections"
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "Which accounts and platforms are connected to each brand and how access is kept alive.",
      "owner": "Workspace owner",
      "roles": [
        "Workspace owner",
        "Admin"
      ],
      "dueDate": "Checked monthly, and after any password change",
      "time": "15 minutes a month",
      "portals": [
        {
          "label": "Connected accounts",
          "href": "#/connections/{slug}"
        },
        {
          "label": "Access",
          "href": "#/access/{slug}"
        }
      ],
      "skills": [
        "Email Deliverability",
        "Social Insights Sync"
      ]
    }
  },
  "team": {
    "module": "Team",
    "title": "Team Playbook",
    "summary": "Bring people in cleanly: work email, seat, access, sign-in, shared folders and required forms.",
    "chapters": [
      {
        "id": "team",
        "label": "Team",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "The person has a work email, an active Business OS seat, access rules that match their role, a sign-in note, shared Drive access and the required contractor forms."
          },
          {
            "type": "steps",
            "title": "Add a team member",
            "items": [
              "Create the work email address and keep the first password ready to share securely.",
              "Add the person under Team with the work email and the Member role.",
              "Set their access: modules, companies and lead scope.",
              "Send the sign-in note with the login link, work email and first password.",
              "Add them to the shared drive folders used by their role.",
              "Create the contractor forms: W-9 for US workers, W-8BEN for workers outside the US and Schedule C for anyone handling customer personal information.",
              "Assign the onboarding template and track completion."
            ]
          },
          {
            "type": "bullets",
            "title": "Roles and scope",
            "items": [
              "Owner and admin always see every company and every section.",
              "Member access is narrowed by rules. A rule with no modules or companies means everything.",
              "Lead scope: all leads, or own leads only. Own scope sees only leads assigned to them, their notes and documents.",
              "Team page and Access page are for owners and admins.",
              "Never put personal Gmail on a business workflow."
            ]
          },
          {
            "type": "checklist",
            "title": "Offboarding",
            "items": [
              "Remove the seat from Team",
              "Remove or disable access rules",
              "Reassign owned leads and clients",
              "Remove shared Drive access",
              "Rotate any shared passwords or tokens the person had",
              "Keep the contractor forms and onboarding record for the required period"
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "How seats, roles and responsibilities are set up and kept current.",
      "owner": "Workspace owner",
      "roles": [
        "Workspace owner",
        "Admin"
      ],
      "dueDate": "Updated in the same week a role changes",
      "time": "20 minutes per new person",
      "portals": [
        {
          "label": "Team",
          "href": "#/team/{slug}"
        },
        {
          "label": "Access",
          "href": "#/access/{slug}"
        },
        {
          "label": "Onboarding",
          "href": "#/onboarding/{slug}"
        }
      ],
      "skills": [
        "Client Growth Referrals",
        "Email Writing"
      ]
    }
  },
  "access": {
    "module": "Access",
    "title": "Access Playbook",
    "summary": "Access rules narrow a member to the sections and companies their role needs.",
    "chapters": [
      {
        "id": "access",
        "label": "Access",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "Every non-admin member has an access rule that matches their role, and a test shows only the intended modules, companies and leads."
          },
          {
            "type": "steps",
            "title": "Set access",
            "items": [
              "Open Team or Access as an owner or admin.",
              "Pick the person by work email.",
              "Choose modules. Naming a parent module opens its sub-tabs, including Playbook.",
              "Choose companies. Empty means all companies. Pick only the brands the role works on.",
              "Set lead scope to all or own.",
              "Save and confirm the row appears in the rules table.",
              "Sign in as the person or review the rule to verify."
            ]
          },
          {
            "type": "bullets",
            "title": "Rules",
            "items": [
              "Owner and admin are always full access. A rule never locks them out.",
              "No rule means full access. A half filled rule is a restriction, not a grant.",
              "Access rules are by work email.",
              "Brand separation is also an access boundary: a sales seat can work one brand without seeing the others.",
              "Review access whenever a role changes or someone leaves.",
              "Do not use access rules to hide a data problem. Fix the data or the rule."
            ]
          },
          {
            "type": "table",
            "title": "Example sales seat",
            "headers": [
              "Field",
              "Value"
            ],
            "rows": [
              [
                "Modules",
                "Search Console, Google Analytics, Sales, Marketing, Technology"
              ],
              [
                "Companies",
                "The assigned brand only"
              ],
              [
                "Lead scope",
                "Own"
              ],
              [
                "Team and Access",
                "Not visible"
              ]
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "Who sees which sections and which companies, and how that decision is recorded.",
      "owner": "Workspace owner",
      "roles": [
        "Workspace owner",
        "Admin"
      ],
      "dueDate": "Reviewed monthly and on every role change",
      "time": "10 minutes a month",
      "portals": [
        {
          "label": "Access",
          "href": "#/access/{slug}"
        },
        {
          "label": "Team",
          "href": "#/team/{slug}"
        }
      ],
      "skills": []
    }
  },
  "onboarding": {
    "module": "Onboarding",
    "title": "Onboarding Playbook",
    "summary": "The onboarding template is the source of truth. Admin steps get the person ready. Employee steps get the person working.",
    "chapters": [
      {
        "id": "admin",
        "label": "Admin checklist",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "All six admin steps are complete and the employee has the work email, Business OS seat, access, invite note, Drive folders and required forms."
          },
          {
            "type": "steps",
            "title": "Admin steps",
            "items": [
              "Create the work email address. Example firstname@agiele.com. Keep the first password ready to share securely.",
              "Reserve the Business OS seat under Team with the work email and Member role.",
              "Set access: modules and companies. Sales only on one company is the usual choice for a sales seat.",
              "Send the sign in note from Team with the login link, work email and first password.",
              "Add them to the shared Drive folders their role uses.",
              "Collect the tax form and Schedule C: W-9 for US workers, W-8BEN for workers outside the US, Schedule C for anyone handling customer personal information. Only that person can read, fill and sign from their own login."
            ]
          },
          {
            "type": "bullets",
            "title": "Template management",
            "items": [
              "Edit the workflow template, then use Apply to everyone to mirror it to all people.",
              "Apply to everyone adds new steps, updates changed steps and removes steps no longer in the template.",
              "Each step can have a detail, a Do this list and pictures.",
              "Untick Show this Do this list to hide the list from the employee without deleting it.",
              "Keep personal names out of the template. Use your Manager."
            ]
          }
        ]
      },
      {
        "id": "employee",
        "label": "Employee checklist",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "The employee has signed in, set up cal.com, added the standard email signature, signed the contractor form, installed Signal, filled payroll details, met the Manager and sent the setup email."
          },
          {
            "type": "steps",
            "title": "Employee steps",
            "items": [
              "Log in to your work email and Agiele Business OS. Open the onboarding mail, create a password of at least 8 characters, then sign in with the work email.",
              "Set up cal.com: set hours, connect Google Calendar and add Google Meet to the event.",
              "Add the standard email signature using the company format.",
              "Download and sign the contractor form from your own login.",
              "Install Signal for internal chat.",
              "Fill in your payroll details.",
              "Schedule a meeting with your Manager.",
              "Send your setup email with everything to clientsuccess@agiele.com."
            ]
          },
          {
            "type": "bullets",
            "title": "Rules",
            "items": [
              "Use the work email for every business tool. Never use personal email.",
              "The contractor form is private to the employee and the owner or admin.",
              "Do not share passwords in chat.",
              "If a step is blocked, ask the Manager instead of skipping it."
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "What has to happen before a new person's first day, and what they do in their first week.",
      "owner": "Workspace owner",
      "roles": [
        "Workspace owner",
        "Admin",
        "New team member"
      ],
      "dueDate": "Started on the day the invite is sent, finished by the end of week one",
      "time": "45 minutes of admin time per new person",
      "portals": [
        {
          "label": "Onboarding",
          "href": "#/onboarding/{slug}"
        },
        {
          "label": "Team",
          "href": "#/team/{slug}"
        }
      ],
      "skills": [
        "Client Growth Referrals",
        "Formatting"
      ]
    }
  },
  "profile": {
    "module": "Company profile",
    "title": "Company Profile Playbook",
    "summary": "A complete, honest profile is the base for every module, asset and report.",
    "chapters": [
      {
        "id": "profile",
        "label": "Company Profile",
        "sections": [
          {
            "type": "callout",
            "title": "Definition of done",
            "text": "Name, slug, domain, industry, tagline, description, owner and status are current. Brand assets are loaded with correct logos, colours and business details. No other brand's assets are mixed in."
          },
          {
            "type": "steps",
            "title": "Complete the profile",
            "items": [
              "Set the legal or trading name and the slug used in links.",
              "Add the domain only if the website is live. Use Website not live yet otherwise.",
              "Pick the industry and write a one line tagline and a short description in plain language.",
              "Set the owner and status.",
              "Open Marketing / Brand assets and confirm logos, profile, covers, colours and details are correct.",
              "Check the palette against the official brand files. Do not invent colours.",
              "Remove or replace any retired logo or old mark."
            ]
          },
          {
            "type": "bullets",
            "title": "Brand asset rules",
            "items": [
              "Use the official logo for the brand. On dark backgrounds use the reversed white logo.",
              "Do not use the old 3iiishop indigo bag logo. Use the official 3iiishop mark.",
              "Service Quote uses its own logo and wordmark, never the Agiele logo.",
              "Colour hex values must match the brand source. Click a swatch in Brand assets to copy it.",
              "Never put another brand's contact details or website in this profile.",
              "No personal names in public brand copy unless the brand owner approved it."
            ]
          },
          {
            "type": "bullets",
            "title": "Profile fields",
            "items": [
              "Name: how the brand appears everywhere.",
              "Domain: live website only.",
              "Industry: the category a buyer would search.",
              "Tagline: one sentence, no hype.",
              "Description: what the brand sells, who it serves and where.",
              "Owner and status: internal only, not public copy."
            ]
          },
          {
            "type": "checklist",
            "title": "Before launch",
            "items": [
              "Name and slug approved",
              "Domain live and correct",
              "Industry and description filled",
              "Tagline written",
              "Logo, avatar and cover loaded",
              "Colour hex codes checked",
              "Business phone, email and address checked",
              "Website and social links checked"
            ]
          }
        ]
      }
    ],
    "meta": {
      "definition": "What a complete, honest company profile holds and how brand assets are kept correct.",
      "owner": "Brand owner",
      "roles": [
        "Brand owner",
        "Marketing lead"
      ],
      "dueDate": "Reviewed each quarter, and before any launch",
      "time": "30 minutes to complete, 10 minutes a quarter",
      "portals": [
        {
          "label": "Company profile",
          "href": "#/profile/{slug}"
        },
        {
          "label": "Brand assets",
          "href": "#/brand-assets/{slug}"
        },
        {
          "label": "Social posts",
          "href": "#/social/{slug}"
        }
      ],
      "skills": [
        "Social Posting",
        "Formatting"
      ]
    }
  }
};
