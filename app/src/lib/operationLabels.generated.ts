// GENERATED from NoClick's API: do not edit. NoClick's agent tools by their titles, every /v1 operation's
// summary, method and risk class (as api_describe answers them), and the apps an agent calls operations of.
export const PLATFORM_TOOL_TITLES: Record<string, string> = {
    "search": "Search NoClick",
    "fetch": "Fetch a doc or object",
    "api_describe": "Describe API operations",
    "api_call": "Call an API operation",
    "quote": "Price a purchase",
    "buy": "Buy a quoted item",
    "delete": "Delete, cancel or revoke"
};

/** name → [summary, method, risk] */
export const OPERATIONS: Record<string, [string, string, string]> = {
    "account_funds_create": ["Add Funds", "POST", "write"],
    "account_payment_links_create": ["Create Payment Link", "POST", "write"],
    "agent_signups_current": ["Get Current", "GET", "read"],
    "agent_signups_current_claim_link": ["New Claim Link", "POST", "write"],
    "agents_a2a": ["A2A Rpc", "POST", "outbound"],
    "agents_a2a_card": ["A2A Card", "GET", "read"],
    "agents_ask": ["Ask Agent", "POST", "outbound"],
    "agents_attachments_create": ["Upload Attachment", "POST", "write"],
    "agents_children": ["Create Child Agent", "POST", "outbound"],
    "agents_children_create": ["Create Child Agent", "POST", "outbound"],
    "agents_coding": ["List Coding Agents", "GET", "read"],
    "agents_conversations_activity": ["Conversation Activity", "GET", "read"],
    "agents_conversations_commands_list": ["List Commands", "GET", "read"],
    "agents_conversations_context": ["Conversation Context", "GET", "read"],
    "agents_conversations_create": ["Start Conversation", "POST", "write"],
    "agents_conversations_fork": ["Fork Conversation", "POST", "write"],
    "agents_conversations_get": ["Read Conversation", "GET", "read"],
    "agents_conversations_hand_back": ["Hand Back", "POST", "write"],
    "agents_conversations_list": ["List Conversations", "GET", "read"],
    "agents_conversations_notes_create": ["Add Note", "POST", "write"],
    "agents_conversations_requests_list": ["List Requests", "GET", "read"],
    "agents_conversations_resume": ["Resume Conversation", "POST", "write"],
    "agents_conversations_revert": ["Revert Conversation", "POST", "write"],
    "agents_conversations_sandbox": ["Get Sandbox", "GET", "read"],
    "agents_conversations_sandbox_files_secret": ["Save Sandbox File As Secret", "POST", "write"],
    "agents_conversations_settings_list": ["Read Conversation Settings", "GET", "read"],
    "agents_conversations_subagents_messages_create": ["Message Subagent", "POST", "outbound"],
    "agents_conversations_tool_servers_list": ["Conversation Tool Servers", "GET", "read"],
    "agents_conversations_tool_servers_reconnect": ["Reconnect Tool Server", "POST", "write"],
    "agents_conversations_update": ["Update Conversation", "PATCH", "write"],
    "agents_conversations_usage": ["Conversation Usage", "GET", "read"],
    "agents_conversations_waiting": ["Waiting Messages", "GET", "read"],
    "agents_conversations_withdraw_question": ["Withdraw Question", "POST", "write"],
    "agents_create": ["Create Agent", "POST", "write"],
    "agents_delete": ["Delete Agent", "DELETE", "destructive"],
    "agents_for_apps_create": ["Agent For Apps", "POST", "write"],
    "agents_get": ["Get Agent", "GET", "read"],
    "agents_grants_delete": ["Revoke Grant", "DELETE", "destructive"],
    "agents_instructions_list": ["Get Instructions", "GET", "read"],
    "agents_jobs_list": ["List Jobs", "GET", "read"],
    "agents_list": ["List Agents", "GET", "read"],
    "agents_memory": ["List Memory", "GET", "read"],
    "agents_memory_delete": ["Delete Memory", "DELETE", "destructive"],
    "agents_memory_get": ["Read Memory", "GET", "read"],
    "agents_memory_replace": ["Save Memory", "PUT", "write"],
    "agents_memory_versions_get": ["Read Memory Version", "GET", "read"],
    "agents_memory_versions_list": ["List Memory Versions", "GET", "read"],
    "agents_memory_versions_restore": ["Restore Memory Version", "POST", "write"],
    "agents_messages_create": ["Send Message", "POST", "outbound"],
    "agents_model_switch": ["Switch Model", "POST", "write"],
    "agents_moves_cancel": ["Cancel Move", "POST", "write"],
    "agents_moves_get": ["Get Move", "GET", "read"],
    "agents_moves_sign_ins_post": ["Connect Sign In", "POST", "write"],
    "agents_pause": ["Pause Agent", "POST", "write"],
    "agents_rehearsals_create": ["Rehearse", "POST", "write"],
    "agents_resume": ["Resume Agent", "POST", "write"],
    "agents_share": ["Get Share", "GET", "read"],
    "agents_share_messages_create": ["Visitor Message", "POST", "outbound"],
    "agents_share_messages_get": ["Visitor Reply", "GET", "read"],
    "agents_share_post": ["Turn On", "POST", "outbound"],
    "agents_share_rotate": ["Rotate Share", "POST", "write"],
    "agents_share_update": ["Update Share", "PATCH", "write"],
    "agents_states_list": ["Agent States", "GET", "read"],
    "agents_tool_access": ["Get Tool Access", "GET", "read"],
    "agents_tool_servers_connect_link": ["Tool Server Connect Link", "POST", "write"],
    "agents_tool_servers_create": ["Add Tool Server", "POST", "write"],
    "agents_tool_servers_delete": ["Remove Tool Server", "DELETE", "destructive"],
    "agents_tool_servers_list": ["List Tool Servers", "GET", "read"],
    "agents_tool_servers_update": ["Update Tool Server", "PATCH", "write"],
    "agents_triggers_create": ["Add Trigger", "POST", "write"],
    "agents_triggers_delete": ["Remove Trigger", "DELETE", "destructive"],
    "agents_triggers_list": ["List Triggers", "GET", "read"],
    "agents_triggers_pause": ["Pause Trigger", "POST", "write"],
    "agents_triggers_resume": ["Resume Trigger", "POST", "write"],
    "agents_triggers_test": ["Rehearse Trigger", "POST", "write"],
    "agents_triggers_update": ["Update Trigger", "PATCH", "write"],
    "agents_update": ["Update Agent", "PATCH", "write"],
    "agents_wakeups_cancel": ["Cancel Wakeup", "POST", "destructive"],
    "agents_wakeups_create": ["Create Wakeup", "POST", "write"],
    "agents_wakeups_get": ["Get Wakeup", "GET", "read"],
    "agents_wakeups_list": ["List Wakeups", "GET", "read"],
    "agents_wakeups_update": ["Update Wakeup", "PATCH", "write"],
    "agents_workspace": ["List Files", "GET", "read"],
    "agents_workspace_files_delete": ["Delete File", "DELETE", "write"],
    "agents_workspace_files_list": ["Read File", "GET", "read"],
    "agents_workspace_files_replace": ["Write File", "PUT", "write"],
    "agents_workspace_url": ["File Url", "GET", "read"],
    "ai_chat_completions_create": ["Chat Completions", "POST", "write"],
    "ai_embeddings_create": ["Create Embeddings", "POST", "write"],
    "ai_images_create": ["Create Image", "POST", "write"],
    "ai_models_list": ["List Models", "GET", "read"],
    "ai_responses_create": ["Create Response", "POST", "write"],
    "ai_transcriptions_create": ["Create Transcription", "POST", "write"],
    "ai_videos_create": ["Create Video", "POST", "write"],
    "approvals_get": ["Get Approval", "GET", "read"],
    "approvals_list": ["List Approvals", "GET", "read"],
    "approvals_policy": ["Get Approval Policy", "GET", "read"],
    "approvals_policy_changes_list": ["List Approval Policy Changes", "GET", "read"],
    "approvals_policy_explain": ["Explain Approval Policy", "POST", "read"],
    "attachments_delete": ["Delete Attachment", "DELETE", "destructive"],
    "attachments_list": ["List Attachments", "GET", "read"],
    "brand": ["Get Brand", "GET", "read"],
    "brand_delete": ["Reset Brand", "DELETE", "destructive"],
    "brand_replace": ["Put Brand", "PUT", "write"],
    "brand_update": ["Patch Brand", "PATCH", "write"],
    "browser_profiles_create": ["Create Profile", "POST", "write"],
    "browser_profiles_delete": ["Delete Profile", "DELETE", "destructive"],
    "browser_profiles_get": ["Get Profile", "GET", "read"],
    "browser_profiles_list": ["List Profiles", "GET", "read"],
    "browser_profiles_login": ["Login", "POST", "outbound"],
    "browser_profiles_sites_delete": ["Forget Site", "DELETE", "destructive"],
    "browsers_act": ["Act", "POST", "outbound"],
    "browsers_content": ["Page Content", "GET", "read"],
    "browsers_create": ["Create Browser", "POST", "write"],
    "browsers_delete": ["Close Browser", "DELETE", "write"],
    "browsers_extract": ["Extract", "POST", "read"],
    "browsers_get": ["Get Browser", "GET", "read"],
    "browsers_goto": ["Goto", "POST", "outbound"],
    "browsers_list": ["List Browsers", "GET", "read"],
    "browsers_screenshot": ["Screenshot", "GET", "read"],
    "browsers_sign_in": ["Sign In", "POST", "outbound"],
    "buckets_create": ["Create Bucket", "POST", "write"],
    "buckets_delete": ["Delete Bucket", "DELETE", "destructive"],
    "buckets_export": ["Export Bucket", "POST", "write"],
    "buckets_get": ["Get Bucket", "GET", "read"],
    "buckets_list": ["List Buckets", "GET", "read"],
    "buckets_notifications_create": ["Notify", "POST", "write"],
    "buckets_notifications_remove": ["Stop Notifying", "POST", "write"],
    "buckets_objects_delete": ["Remove Object", "DELETE", "write"],
    "buckets_objects_list": ["List Or Read Objects", "GET", "read"],
    "buckets_objects_replace": ["Put Object", "PUT", "write"],
    "buckets_objects_versions_list": ["Object Versions", "GET", "read"],
    "buckets_objects_versions_restore": ["Restore Object Version", "POST", "write"],
    "buckets_signed_urls_create": ["Signed Url", "POST", "read"],
    "buckets_update": ["Update Bucket", "PATCH", "write"],
    "buckets_uploads_abort": ["Abort Upload", "POST", "write"],
    "buckets_uploads_complete": ["Complete Upload", "POST", "write"],
    "buckets_uploads_create": ["Start Upload", "POST", "write"],
    "buckets_uploads_part_urls_create": ["Upload Part Urls", "POST", "write"],
    "builder_skills_create": ["Create Builder Skill", "POST", "write"],
    "builder_skills_delete": ["Delete Builder Skill", "DELETE", "destructive"],
    "builder_skills_expression": ["Preview Builder Skill Expression", "POST", "read"],
    "builder_skills_get": ["Get Builder Skill", "GET", "read"],
    "builder_skills_list": ["List Builder Skills", "GET", "read"],
    "builder_skills_update": ["Update Builder Skill", "PATCH", "write"],
    "builder_skills_workflow_replace": ["Save Builder Skill Workflow", "PUT", "write"],
    "cards_close": ["Close", "POST", "destructive"],
    "cards_create": ["Create Card", "POST", "spend"],
    "cards_freeze": ["Freeze", "POST", "write"],
    "cards_funding": ["Funding", "GET", "read"],
    "cards_get": ["Get Card", "GET", "read"],
    "cards_list": ["List Cards", "GET", "read"],
    "cards_merchant_categories_list": ["Merchant Categories", "GET", "read"],
    "cards_program": ["Get Program", "GET", "read"],
    "cards_transactions_dispute": ["Dispute", "POST", "outbound"],
    "cards_transactions_get": ["Get Transaction", "GET", "read"],
    "cards_transactions_list": ["Transactions", "GET", "read"],
    "cards_unfreeze": ["Unfreeze", "POST", "sensitive"],
    "cards_update": ["Update Card", "PATCH", "write"],
    "channels_attachments_create": ["Upload Attachment", "POST", "write"],
    "channels_bookmarks_create": ["Add Bookmark", "POST", "write"],
    "channels_bookmarks_delete": ["Remove Bookmark", "DELETE", "write"],
    "channels_bookmarks_list": ["List Bookmarks", "GET", "read"],
    "channels_bookmarks_update": ["Update Bookmark", "PATCH", "write"],
    "channels_close": ["Close Channel", "POST", "destructive"],
    "channels_create": ["Create Channel", "POST", "write"],
    "channels_delete": ["Delete Channel", "DELETE", "destructive"],
    "channels_files_list": ["List Files", "GET", "read"],
    "channels_get": ["Get Channel", "GET", "read"],
    "channels_join": ["Join Channel", "POST", "write"],
    "channels_leave": ["Leave Channel", "POST", "write"],
    "channels_links_list": ["List Links", "GET", "read"],
    "channels_list": ["List Channels", "GET", "read"],
    "channels_members_create": ["Add Member", "POST", "write"],
    "channels_members_delete": ["Remove Member", "DELETE", "destructive"],
    "channels_messages_create": ["Post Message", "POST", "outbound"],
    "channels_messages_follow": ["Follow Thread", "POST", "write"],
    "channels_messages_follow_delete": ["Unfollow Thread", "DELETE", "write"],
    "channels_messages_get": ["Get Message", "GET", "read"],
    "channels_messages_list": ["List Messages", "GET", "read"],
    "channels_messages_pin": ["Pin Message", "POST", "write"],
    "channels_messages_pin_delete": ["Unpin Message", "DELETE", "write"],
    "channels_messages_reactions_create": ["React", "POST", "write"],
    "channels_messages_reactions_delete": ["Unreact", "DELETE", "write"],
    "channels_messages_read": ["Read Thread", "POST", "write"],
    "channels_messages_replies_list": ["List Replies", "GET", "read"],
    "channels_mute": ["Mute Channel", "POST", "write"],
    "channels_mute_delete": ["Unmute Channel", "DELETE", "write"],
    "channels_pins_list": ["List Pins", "GET", "read"],
    "channels_read": ["Mark Read", "POST", "write"],
    "channels_reopen": ["Reopen Channel", "POST", "write"],
    "channels_sections_list": ["Get Sections", "GET", "read"],
    "channels_sections_replace": ["Save Sections", "PUT", "write"],
    "channels_star": ["Star Channel", "POST", "write"],
    "channels_star_delete": ["Unstar Channel", "DELETE", "write"],
    "channels_subscriptions_create": ["Subscribe", "POST", "write"],
    "channels_subscriptions_delete": ["Unsubscribe", "DELETE", "destructive"],
    "channels_subscriptions_get": ["Get Subscription", "GET", "read"],
    "channels_subscriptions_list": ["List Subscriptions", "GET", "read"],
    "channels_threads_list": ["List Threads", "GET", "read"],
    "channels_triggers_create": ["Add Channel Trigger", "POST", "write"],
    "channels_triggers_delete": ["Remove Channel Trigger", "DELETE", "destructive"],
    "channels_triggers_list": ["List Channel Triggers", "GET", "read"],
    "channels_update": ["Update Channel", "PATCH", "write"],
    "checkout_sessions_cancel": ["Cancel Checkout Session", "POST", "write"],
    "checkout_sessions_complete": ["Complete Checkout Session", "POST", "write"],
    "checkout_sessions_create": ["Create Checkout Session", "POST", "write"],
    "checkout_sessions_get": ["Get Checkout Session", "GET", "read"],
    "compute": ["List Compute", "GET", "read"],
    "connected_apps_update": ["Update Connected App", "PATCH", "write"],
    "connections_access": ["Connection Access", "GET", "read"],
    "connections_access_post": ["Connection Access", "POST", "read"],
    "connections_agent": ["Number Agent", "GET", "read"],
    "connections_agent_post": ["Make Number Agent", "POST", "write"],
    "connections_chat_profiles_list": ["Chat Profiles", "GET", "read"],
    "connections_connect_links_create": ["Request Credential", "POST", "write"],
    "connections_connect_links_create_post": ["Create Connect Link", "POST", "write"],
    "connections_connect_links_delete": ["Cancel Credential Request", "DELETE", "write"],
    "connections_connect_links_list": ["List Credential Requests", "GET", "read"],
    "connections_create": ["Create Connection", "POST", "write"],
    "connections_delete": ["Delete Connection", "DELETE", "destructive"],
    "connections_get": ["Get Connection", "GET", "read"],
    "connections_list": ["List Connections", "GET", "read"],
    "connections_lookup": ["Lookup", "POST", "read"],
    "connections_operations_run": ["Run Connection Operation", "POST", "outbound"],
    "connections_require_approval": ["Require Approval", "POST", "write"],
    "connections_require_approval_delete": ["Lift Approval", "DELETE", "write"],
    "connections_sign_ins_create": ["Sign In", "POST", "write"],
    "connections_sign_ins_finish": ["Finish Sign In", "POST", "write"],
    "connections_test_account": ["Mark Test Account", "POST", "write"],
    "connections_update": ["Rename Connection", "PATCH", "write"],
    "connections_usage": ["Connection Usage", "GET", "read"],
    "connections_verify": ["Verify Connection", "POST", "read"],
    "databases_branches_create": ["Branch", "POST", "write"],
    "databases_branches_list": ["List Branches", "GET", "read"],
    "databases_connection_url": ["Connection Url", "POST", "write"],
    "databases_create": ["Create Database", "POST", "write"],
    "databases_delete": ["Delete Database", "DELETE", "destructive"],
    "databases_export": ["Export Database", "POST", "write"],
    "databases_get": ["Get Database", "GET", "read"],
    "databases_list": ["List Databases", "GET", "read"],
    "databases_migrations_create": ["Migrate", "POST", "write"],
    "databases_migrations_list": ["List Migrations", "GET", "read"],
    "databases_query": ["Query", "POST", "write"],
    "databases_restore": ["Restore", "POST", "destructive"],
    "databases_schema": ["Schema", "GET", "read"],
    "delete_previews_create": ["Preview Deletion", "POST", "read"],
    "deployments_cancel": ["Cancel Deployment", "POST", "destructive"],
    "deployments_check": ["Check Deployment", "POST", "write"],
    "deployments_get": ["Get Deployment", "GET", "read"],
    "deployments_logs_list": ["Deployment Logs", "GET", "read"],
    "deployments_promote": ["Promote Deployment", "POST", "write"],
    "deployments_requests_list": ["Deployment Requests", "GET", "read"],
    "deploys_create": ["Deploy Repository", "POST", "write"],
    "dicts_clear": ["Clear Dict", "POST", "destructive"],
    "dicts_create": ["Create Dict", "POST", "write"],
    "dicts_delete": ["Delete Dict", "DELETE", "destructive"],
    "dicts_export": ["Export Dict", "POST", "write"],
    "dicts_get": ["Get Dict", "GET", "read"],
    "dicts_history": ["Dict History", "GET", "read"],
    "dicts_history_restore": ["Restore Dict Entry", "POST", "write"],
    "dicts_items_create": ["Put Items", "POST", "write"],
    "dicts_items_delete": ["Remove Item", "DELETE", "write"],
    "dicts_items_get": ["Get Item", "GET", "read"],
    "dicts_items_increment": ["Increment", "POST", "write"],
    "dicts_items_list": ["List Items", "GET", "read"],
    "dicts_items_replace": ["Put Item", "PUT", "write"],
    "dicts_list": ["List Dicts", "GET", "read"],
    "domains_agreement": ["Agreement", "GET", "read"],
    "domains_connect": ["Connect", "POST", "write"],
    "domains_create": ["Buy", "POST", "spend"],
    "domains_delete": ["Delete Domain", "DELETE", "destructive"],
    "domains_dns_create": ["Dns Set", "POST", "write"],
    "domains_dns_delete": ["Dns Delete", "DELETE", "destructive"],
    "domains_dns_list": ["Dns Records", "GET", "read"],
    "domains_get": ["Get Domain", "GET", "read"],
    "domains_list": ["List Domains", "GET", "read"],
    "domains_renew": ["Renew", "POST", "spend"],
    "domains_search": ["Search", "GET", "read"],
    "domains_transfer_in": ["Transfer In", "POST", "spend"],
    "domains_transfer_quote": ["Transfer Quote", "GET", "read"],
    "domains_update": ["Update Domain", "PATCH", "write"],
    "domains_use_noclick_dns_create": ["Use Noclick Dns", "POST", "write"],
    "domains_verify": ["Verify", "POST", "write"],
    "estimates_create": ["Estimate Monthly Cost", "POST", "read"],
    "estimates_kinds_list": ["List Estimate Kinds", "GET", "read"],
    "events_get": ["Get Event", "GET", "read"],
    "events_list": ["List Events", "GET", "read"],
    "events_types_list": ["Event Types", "GET", "read"],
    "feedback": ["Send Feedback", "POST", "write"],
    "harnesses_list": ["List Harnesses", "GET", "read"],
    "harnesses_models_list": ["List Harness Models", "GET", "read"],
    "humans_owner_answer": ["Get Answer", "GET", "read"],
    "humans_owner_answer_post": ["Set Answer", "POST", "write"],
    "humans_owner_email": ["Add Owner Email", "POST", "outbound"],
    "humans_owner_email_confirm": ["Confirm Owner Email", "POST", "outbound"],
    "humans_owner_reach": ["Get Reach", "GET", "read"],
    "humans_requests_create": ["Create Request", "POST", "outbound"],
    "inboxes_create": ["Create Inbox", "POST", "write"],
    "inboxes_delete": ["Delete Inbox", "DELETE", "destructive"],
    "inboxes_get": ["Get Inbox", "GET", "read"],
    "inboxes_list": ["List Inboxes", "GET", "read"],
    "inboxes_messages_create": ["Send", "POST", "outbound"],
    "inboxes_messages_get": ["Get Message", "GET", "read"],
    "inboxes_messages_list": ["List Messages", "GET", "read"],
    "inboxes_messages_reply": ["Reply", "POST", "outbound"],
    "inboxes_threads_get": ["Get Thread", "GET", "read"],
    "inboxes_threads_list": ["List Threads", "GET", "read"],
    "inboxes_update": ["Update Inbox", "PATCH", "write"],
    "inboxes_wait_for": ["Wait For", "POST", "read"],
    "integrations_events_list": ["List Events", "GET", "read"],
    "integrations_get": ["Describe Integration", "GET", "read"],
    "integrations_list": ["List Integrations", "GET", "read"],
    "integrations_operations_get": ["Describe Operation", "GET", "read"],
    "integrations_operations_list": ["List Operations", "GET", "read"],
    "keys_update": ["Update Key", "PATCH", "write"],
    "listeners_cursor": ["Read Cursor", "GET", "read"],
    "listeners_cursor_replace": ["Write Cursor", "PUT", "write"],
    "listeners_get": ["Get Listener", "GET", "read"],
    "listeners_list": ["List Listeners", "GET", "read"],
    "listeners_wake": ["Wake", "POST", "write"],
    "machines_agents_list": ["List Agents", "GET", "read"],
    "machines_create": ["Create Machine", "POST", "spend"],
    "machines_delete": ["Delete Machine", "DELETE", "destructive"],
    "machines_exec": ["Exec Command", "POST", "write"],
    "machines_files_list": ["Read File", "GET", "read"],
    "machines_files_replace": ["Write File", "PUT", "write"],
    "machines_get": ["Get Machine", "GET", "read"],
    "machines_list": ["List Machines", "GET", "read"],
    "machines_ports_create": ["Expose Port", "POST", "write"],
    "machines_ports_delete": ["Close Port", "DELETE", "write"],
    "machines_restart": ["Restart Machine", "POST", "write"],
    "machines_sizes_list": ["List Sizes", "GET", "read"],
    "machines_start": ["Start Machine", "POST", "write"],
    "machines_stop": ["Stop Machine", "POST", "write"],
    "machines_update": ["Update Machine", "PATCH", "write"],
    "machines_vetting": ["Get Vetting", "GET", "read"],
    "mcp_servers_clients_list": ["List Clients", "GET", "read"],
    "mcp_servers_create": ["Create Server", "POST", "write"],
    "mcp_servers_delete": ["Delete Server", "DELETE", "destructive"],
    "mcp_servers_get": ["Get Server", "GET", "read"],
    "mcp_servers_list": ["List Servers", "GET", "read"],
    "mcp_servers_rotate": ["Rotate Server", "POST", "write"],
    "mcp_servers_update": ["Update Server", "PATCH", "write"],
    "me_workspaces_list": ["My Workspaces", "GET", "read"],
    "memories_create": ["Create Memory", "POST", "write"],
    "memories_delete": ["Delete Memory", "DELETE", "destructive"],
    "memories_entries_delete": ["Forget Entry", "DELETE", "destructive"],
    "memories_entries_get": ["Read Entry", "GET", "read"],
    "memories_entries_list": ["List Entries", "GET", "read"],
    "memories_entries_replace": ["Save Entry", "PUT", "write"],
    "memories_entries_versions_get": ["Read Entry Version", "GET", "read"],
    "memories_entries_versions_list": ["List Entry Versions", "GET", "read"],
    "memories_entries_versions_restore": ["Restore Entry Version", "POST", "write"],
    "memories_get": ["Get Memory", "GET", "read"],
    "memories_list": ["List Memories", "GET", "read"],
    "memories_update": ["Update Memory", "PATCH", "write"],
    "moves_current": ["Current", "GET", "read"],
    "moves_current_checkout_replace": ["Put Checkout", "PUT", "write"],
    "moves_current_consent_replace": ["Put Consent", "PUT", "write"],
    "moves_current_files_replace": ["Put File", "PUT", "write"],
    "moves_current_finish": ["Finish", "POST", "write"],
    "moves_current_instructions_replace": ["Put Instructions", "PUT", "write"],
    "moves_current_mcp_servers_replace": ["Put Mcp Server", "PUT", "write"],
    "moves_current_memories_replace": ["Put Memory", "PUT", "write"],
    "moves_current_note_replace": ["Put Note", "PUT", "write"],
    "moves_current_plan_link": ["Plan Link", "POST", "write"],
    "moves_current_repo": ["Repo", "POST", "write"],
    "moves_current_secrets_replace": ["Put Secret", "PUT", "write"],
    "moves_current_session_replace": ["Put Session", "PUT", "write"],
    "moves_current_setup_replace": ["Put Setup", "PUT", "write"],
    "moves_current_skills_replace": ["Put Skill", "PUT", "write"],
    "moves_current_source_replace": ["Set Source", "PUT", "write"],
    "notifications_list": ["Get Notifications", "GET", "read"],
    "notifications_update": ["Update Notifications", "PATCH", "write"],
    "operations_cancel": ["Cancel Operation", "POST", "destructive"],
    "operations_failures_list": ["List Operation Failures", "GET", "read"],
    "operations_get": ["Get Operation", "GET", "read"],
    "operations_list": ["List Operations", "GET", "read"],
    "operations_summary": ["Operations Summary", "GET", "read"],
    "operations_tool_calls_list": ["Operation Tool Calls", "GET", "read"],
    "operations_undo": ["Undo Operation", "POST", "write"],
    "operations_updates_list": ["List Job Updates", "GET", "read"],
    "operations_wait": ["Wait Operation", "GET", "read"],
    "organizations_get": ["Get Organization", "GET", "read"],
    "organizations_invites_get": ["Get Invite", "GET", "read"],
    "organizations_invites_list": ["List Invites", "GET", "read"],
    "organizations_list": ["List Organizations", "GET", "read"],
    "organizations_members_list": ["List Members", "GET", "read"],
    "organizations_slugs_get": ["Check Slug", "GET", "read"],
    "organizations_spend_cap": ["Get Spend Cap", "GET", "read"],
    "organizations_sso": ["Get Sso", "GET", "read"],
    "phone_numbers_answer": ["Answer Number", "POST", "write"],
    "phone_numbers_available": ["Search Numbers", "GET", "read"],
    "phone_numbers_calls_create": ["Place Call", "POST", "outbound"],
    "phone_numbers_calls_get": ["Get Call", "GET", "read"],
    "phone_numbers_calls_hang_up": ["Hang Up Call", "POST", "write"],
    "phone_numbers_calls_list": ["List Calls", "GET", "read"],
    "phone_numbers_connect": ["Connect Number", "POST", "write"],
    "phone_numbers_connectable": ["Connectable Numbers", "GET", "read"],
    "phone_numbers_coverage": ["Number Coverage", "GET", "read"],
    "phone_numbers_create": ["Buy Number", "POST", "spend"],
    "phone_numbers_delete": ["Release Number", "DELETE", "destructive"],
    "phone_numbers_disconnect": ["Disconnect Number", "POST", "destructive"],
    "phone_numbers_documents_create": ["Upload Document", "POST", "write"],
    "phone_numbers_documents_delete": ["Remove Document", "DELETE", "write"],
    "phone_numbers_documents_list": ["List Documents", "GET", "read"],
    "phone_numbers_get": ["Get Number", "GET", "read"],
    "phone_numbers_list": ["List Numbers", "GET", "read"],
    "phone_numbers_orders_get": ["Get Order", "GET", "read"],
    "phone_numbers_orders_list": ["List Orders", "GET", "read"],
    "phone_numbers_orders_resubmit": ["Resubmit Order", "POST", "write"],
    "phone_numbers_places_list": ["Number Places", "GET", "read"],
    "phone_numbers_port_in": ["Port In", "POST", "spend"],
    "phone_numbers_port_in_retry": ["Retry Port", "POST", "write"],
    "phone_numbers_texts_list": ["List Texts", "GET", "read"],
    "phone_numbers_update": ["Update Number", "PATCH", "write"],
    "policies_list": ["List Policies", "GET", "read"],
    "policy": ["Get Policy", "GET", "read"],
    "policy_add": ["Add Rules", "POST", "sensitive"],
    "policy_evaluate": ["Evaluate", "POST", "read"],
    "policy_remove": ["Remove Rules", "POST", "sensitive"],
    "policy_replace": ["Put Policy", "PUT", "sensitive"],
    "popups_list": ["Get Popups", "GET", "read"],
    "popups_seen": ["Get Seen Once", "GET", "read"],
    "popups_seen_update": ["Update Seen Once", "PATCH", "write"],
    "popups_update": ["Update Popups", "PATCH", "write"],
    "projects_access_revoke": ["Revoke Access", "POST", "write"],
    "projects_account_key": ["Get Account Key", "GET", "read"],
    "projects_account_key_replace": ["Give Account Key", "PUT", "write"],
    "projects_account_key_revoke": ["Revoke Account Key", "POST", "write"],
    "projects_account_key_rotate": ["Rotate Account Key", "POST", "write"],
    "projects_analytics_list": ["Project Analytics", "GET", "read"],
    "projects_analytics_summary": ["Projects Analytics Summary", "GET", "read"],
    "projects_bindings_create": ["Bind", "POST", "write"],
    "projects_bindings_delete": ["Unbind", "DELETE", "destructive"],
    "projects_bindings_get": ["Get Binding", "GET", "read"],
    "projects_bindings_list": ["List Bindings", "GET", "read"],
    "projects_create": ["Create Project", "POST", "write"],
    "projects_current": ["Current Project", "GET", "read"],
    "projects_current_resources_create": ["Resolve Resource", "POST", "write"],
    "projects_delete": ["Delete Project", "DELETE", "destructive"],
    "projects_deployments_create": ["Deploy", "POST", "write"],
    "projects_deployments_list": ["List Deployments", "GET", "read"],
    "projects_domains_create": ["Add Domain", "POST", "write"],
    "projects_domains_delete": ["Remove Domain", "DELETE", "destructive"],
    "projects_domains_list": ["List Domains", "GET", "read"],
    "projects_durable_objects_delete": ["Delete Durable Object Class", "DELETE", "destructive"],
    "projects_durable_objects_list": ["List Durable Objects", "GET", "read"],
    "projects_durable_objects_objects_list": ["List Durable Object Instances", "GET", "read"],
    "projects_email": ["Email Status", "GET", "read"],
    "projects_email_broadcasts_create": ["Broadcast", "POST", "outbound"],
    "projects_email_codes_create": ["Send Code", "POST", "outbound"],
    "projects_email_messages_list": ["Email Messages", "GET", "read"],
    "projects_email_post": ["Enable Email", "POST", "write"],
    "projects_email_resubscribe": ["Resubscribe", "POST", "write"],
    "projects_email_send": ["Send Email", "POST", "outbound"],
    "projects_export": ["Export Project", "POST", "write"],
    "projects_get": ["Get Project", "GET", "read"],
    "projects_list": ["List Projects", "GET", "read"],
    "projects_live": ["Get Live", "GET", "read"],
    "projects_live_changes_create": ["Hand Off", "POST", "outbound"],
    "projects_live_coder": ["Get Coder", "GET", "read"],
    "projects_live_detach": ["Detach", "POST", "write"],
    "projects_live_edits_list": ["List Edits", "GET", "read"],
    "projects_live_end": ["End Session", "POST", "write"],
    "projects_live_enter_links_create": ["Enter Link", "POST", "write"],
    "projects_live_exec": ["Exec Command", "POST", "write"],
    "projects_live_sessions_create": ["Start Session", "POST", "write"],
    "projects_logs_list": ["Project Logs", "GET", "read"],
    "projects_payments_create": ["Enable Payments", "POST", "write"],
    "projects_payments_list": ["Payments Status", "GET", "read"],
    "projects_previews_link": ["Preview Link", "POST", "write"],
    "projects_previews_links_revoke": ["Revoke Preview Links", "POST", "write"],
    "projects_public": ["Make Public", "POST", "write"],
    "projects_public_delete": ["Make Private", "DELETE", "write"],
    "projects_schedules_create": ["Put Schedule", "POST", "write"],
    "projects_schedules_list": ["List Schedules", "GET", "read"],
    "projects_secrets_delete": ["Delete Secret", "DELETE", "destructive"],
    "projects_secrets_list": ["List Secrets", "GET", "read"],
    "projects_secrets_versions_list": ["Project Secret Versions", "GET", "read"],
    "projects_secrets_versions_restore": ["Restore Project Secret", "POST", "write"],
    "projects_settings_delete": ["Delete Setting", "DELETE", "write"],
    "projects_settings_list": ["List Settings", "GET", "read"],
    "projects_settings_replace": ["Set Setting", "PUT", "write"],
    "projects_settings_versions_list": ["Project Setting Versions", "GET", "read"],
    "projects_settings_versions_restore": ["Restore Project Setting", "POST", "write"],
    "projects_sign_in": ["Sign In Status", "GET", "read"],
    "projects_sign_in_post": ["Enable Sign In", "POST", "write"],
    "projects_sign_in_upgrade": ["Upgrade Sign In", "POST", "write"],
    "projects_subscriptions_create": ["Subscribe", "POST", "write"],
    "projects_subscriptions_delete": ["Unsubscribe", "DELETE", "destructive"],
    "projects_subscriptions_deliveries_list": ["List Subscription Deliveries", "GET", "read"],
    "projects_subscriptions_get": ["Get Subscription", "GET", "read"],
    "projects_subscriptions_list": ["List Subscriptions", "GET", "read"],
    "projects_subscriptions_test": ["Send Test Event", "POST", "outbound"],
    "projects_unpublish": ["Unpublish Project", "POST", "write"],
    "projects_update": ["Update Project", "PATCH", "write"],
    "projects_usage": ["Project Usage", "GET", "read"],
    "queues_clear": ["Clear Queue", "POST", "destructive"],
    "queues_create": ["Create Queue", "POST", "write"],
    "queues_dead_letters_delete": ["Discard", "DELETE", "write"],
    "queues_dead_letters_list": ["Dead Letters", "GET", "read"],
    "queues_dead_letters_retry": ["Retry", "POST", "write"],
    "queues_delete": ["Delete Queue", "DELETE", "destructive"],
    "queues_depth": ["Depth History", "GET", "read"],
    "queues_export": ["Export Queue", "POST", "write"],
    "queues_get": ["Get Queue", "GET", "read"],
    "queues_list": ["List Queues", "GET", "read"],
    "queues_messages_ack": ["Ack", "POST", "write"],
    "queues_messages_create": ["Put Messages", "POST", "write"],
    "queues_messages_get": ["Get Message", "GET", "read"],
    "queues_messages_list": ["Take Messages", "GET", "write"],
    "queues_messages_nack": ["Nack", "POST", "write"],
    "queues_messages_release": ["Release", "POST", "write"],
    "queues_update": ["Update Queue", "PATCH", "write"],
    "quotes_create": ["Create Quote", "POST", "read"],
    "quotes_get": ["Get Quote", "GET", "read"],
    "quotes_kinds_list": ["Quote Kinds", "GET", "read"],
    "quotes_purchase": ["Purchase Quote", "POST", "write"],
    "referral": ["Get Referral", "GET", "read"],
    "referral_apply": ["Apply Referral", "POST", "write"],
    "regions_list": ["List Regions", "GET", "read"],
    "render": ["Create Render", "POST", "write"],
    "repos_backups_list": ["List Backups", "GET", "read"],
    "repos_backups_restore": ["Restore Backup", "POST", "write"],
    "repos_branches_list": ["Branches", "GET", "read"],
    "repos_branches_update": ["Move Branch", "PATCH", "write"],
    "repos_clone_url": ["Clone Url", "POST", "write"],
    "repos_commits_create": ["Commit", "POST", "write"],
    "repos_commits_get": ["Commit Changes", "GET", "read"],
    "repos_commits_list": ["History", "GET", "read"],
    "repos_create": ["Create Repo", "POST", "write"],
    "repos_delete": ["Delete Repo", "DELETE", "destructive"],
    "repos_export": ["Export Repo", "POST", "write"],
    "repos_files_list": ["Files", "GET", "read"],
    "repos_get": ["Get Repo", "GET", "read"],
    "repos_list": ["List Repos", "GET", "read"],
    "repos_public": ["Make Repo Public", "POST", "write"],
    "repos_public_delete": ["Make Repo Private", "DELETE", "write"],
    "requests_list": ["List Requests", "GET", "read"],
    "rooms_ask": ["Ask Room", "POST", "write"],
    "rooms_events_create": ["Publish Room Event", "POST", "write"],
    "rooms_events_list": ["Room Events", "GET", "read"],
    "rooms_presence": ["Room Presence", "GET", "read"],
    "run": ["Run", "POST", "outbound"],
    "sandboxes_create": ["Create Sandbox", "POST", "write"],
    "sandboxes_delete": ["Delete Sandbox", "DELETE", "destructive"],
    "sandboxes_exec": ["Exec Command", "POST", "write"],
    "sandboxes_files_list": ["Read File", "GET", "read"],
    "sandboxes_files_replace": ["Write File", "PUT", "write"],
    "sandboxes_get": ["Get Sandbox", "GET", "read"],
    "sandboxes_list": ["List Sandboxes", "GET", "read"],
    "schedules_delete": ["Delete Schedule", "DELETE", "destructive"],
    "schedules_get": ["Get Schedule", "GET", "read"],
    "schedules_pause": ["Pause Schedule", "POST", "write"],
    "schedules_resume": ["Resume Schedule", "POST", "write"],
    "schedules_run": ["Run Schedule", "POST", "write"],
    "secrets_create": ["Create Secret", "POST", "write"],
    "secrets_delete": ["Delete Secret", "DELETE", "destructive"],
    "secrets_get": ["Get Secret", "GET", "read"],
    "secrets_list": ["List Secrets", "GET", "read"],
    "secrets_values_from_vault": ["Copy From Vault", "POST", "write"],
    "secrets_versions_list": ["Secret Versions", "GET", "read"],
    "secrets_versions_restore": ["Restore Secret", "POST", "write"],
    "shares_create": ["Create Share", "POST", "outbound"],
    "shares_delete": ["Delete Share", "DELETE", "destructive"],
    "shares_get": ["Get Share", "GET", "read"],
    "shares_invite_links_create": ["Invite Link", "POST", "write"],
    "shares_leave": ["Leave Share", "POST", "write"],
    "shares_list": ["List Shares", "GET", "read"],
    "shares_update": ["Update Share", "PATCH", "write"],
    "skills_create": ["Create Skill", "POST", "write"],
    "skills_delete": ["Delete Skill", "DELETE", "destructive"],
    "skills_files_list": ["Read Files", "GET", "read"],
    "skills_get": ["Get Skill", "GET", "read"],
    "skills_list": ["List Skills", "GET", "read"],
    "skills_update": ["Update Skill", "PATCH", "write"],
    "skills_versions_create": ["Save Version", "POST", "write"],
    "skills_versions_get": ["Get Version", "GET", "read"],
    "skills_versions_list": ["List Versions", "GET", "read"],
    "skills_versions_restore": ["Restore Version", "POST", "write"],
    "status": ["Get Status", "GET", "read"],
    "step_types_check": ["Check Step Settings", "POST", "read"],
    "step_types_get": ["Get Step Type", "GET", "read"],
    "step_types_list": ["List Step Types", "GET", "read"],
    "step_types_options_create": ["List Step Type Options", "POST", "read"],
    "step_types_output_shape": ["Get Step Output Shape", "GET", "read"],
    "templates_vote": ["Get Template Vote", "GET", "read"],
    "templates_vote_replace": ["Vote On Template", "PUT", "write"],
    "texting_registrations_create": ["Create Registration", "POST", "spend"],
    "texting_registrations_delete": ["Delete Registration", "DELETE", "destructive"],
    "texting_registrations_get": ["Get Registration", "GET", "read"],
    "texting_registrations_list": ["List Registrations", "GET", "read"],
    "texting_registrations_update": ["Correct Registration", "PATCH", "write"],
    "texting_registrations_verify": ["Verify Registration", "POST", "write"],
    "tool_calls_list": ["List Tool Calls", "GET", "read"],
    "tool_calls_summary": ["Tool Calls Summary", "GET", "read"],
    "toolkits_call": ["Call Tool", "POST", "outbound"],
    "toolkits_definitions_create": ["Tool Definitions", "POST", "read"],
    "trash": ["List Trash", "GET", "read"],
    "trash_delete": ["Purge", "DELETE", "destructive"],
    "trash_get": ["Get Item", "GET", "read"],
    "trash_restore": ["Restore", "POST", "write"],
    "usage": ["Get Usage", "GET", "read"],
    "usage_limits_account_replace": ["Set Account Cap", "PUT", "write"],
    "usage_limits_list": ["Get Usage Limits", "GET", "read"],
    "usage_series_list": ["Get Usage Series", "GET", "read"],
    "users_create": ["Create User", "POST", "write"],
    "users_delete": ["Delete User", "DELETE", "destructive"],
    "users_export": ["Export User", "POST", "write"],
    "users_get": ["Get User", "GET", "read"],
    "users_list": ["List Users", "GET", "read"],
    "users_phone_check": ["Check User Phone", "POST", "write"],
    "users_phone_verify": ["Verify User Phone", "POST", "outbound"],
    "users_spending_pause": ["Pause Spending", "POST", "write"],
    "users_spending_resume": ["Resume Spending", "POST", "sensitive"],
    "users_suspend": ["Suspend User", "POST", "write"],
    "users_update": ["Update User", "PATCH", "write"],
    "volumes_copy": ["Copy Files", "POST", "write"],
    "volumes_create": ["Create Volume", "POST", "write"],
    "volumes_delete": ["Delete Volume", "DELETE", "destructive"],
    "volumes_export": ["Export Volume", "POST", "write"],
    "volumes_files_delete": ["Remove Files", "DELETE", "write"],
    "volumes_files_list": ["Read Files", "GET", "read"],
    "volumes_files_replace": ["Write File", "PUT", "write"],
    "volumes_get": ["Get Volume", "GET", "read"],
    "volumes_list": ["List Volumes", "GET", "read"],
    "webhooks_create": ["Create Webhook", "POST", "write"],
    "webhooks_delete": ["Delete Webhook", "DELETE", "destructive"],
    "webhooks_deliveries_list": ["List Deliveries", "GET", "read"],
    "webhooks_deliveries_redeliver": ["Redeliver", "POST", "outbound"],
    "webhooks_get": ["Get Webhook", "GET", "read"],
    "webhooks_list": ["List Webhooks", "GET", "read"],
    "webhooks_test": ["Test Webhook", "POST", "outbound"],
    "webhooks_update": ["Update Webhook", "PATCH", "write"],
    "workflow_examples_get": ["Get Workflow Example", "GET", "read"],
    "workflow_examples_list": ["List Workflow Examples", "GET", "read"],
    "workflows_approvals_get": ["Get Workflow Approval", "GET", "read"],
    "workflows_approvals_list": ["List Workflow Approvals", "GET", "read"],
    "workflows_builder": ["Workflow Builder", "GET", "read"],
    "workflows_builds_answer": ["Answer Build", "POST", "write"],
    "workflows_builds_create": ["Start Build", "POST", "write"],
    "workflows_connections_lend": ["Lend Connection", "POST", "write"],
    "workflows_connections_lend_delete": ["Withdraw Connection Lend", "DELETE", "write"],
    "workflows_connections_list": ["Workflow Connection Display Info", "GET", "read"],
    "workflows_create": ["Create Workflow", "POST", "write"],
    "workflows_delete": ["Delete Workflow", "DELETE", "destructive"],
    "workflows_drafts_create": ["Draft Steps", "POST", "write"],
    "workflows_edits_create": ["Edit Workflow", "POST", "write"],
    "workflows_endpoint": ["Call Endpoint", "POST", "outbound"],
    "workflows_endpoint_replace": ["Put Endpoint", "PUT", "outbound"],
    "workflows_endpoint_runs_get": ["Read Endpoint Run", "GET", "read"],
    "workflows_expression": ["Preview Workflow Expression", "POST", "read"],
    "workflows_files_create": ["Create Workflow File", "POST", "write"],
    "workflows_files_delete": ["Delete Workflow File", "DELETE", "destructive"],
    "workflows_files_get": ["Get Workflow File", "GET", "read"],
    "workflows_files_list": ["List Workflow Files", "GET", "read"],
    "workflows_folders_create": ["Create Workflow Folder", "POST", "write"],
    "workflows_folders_delete": ["Delete Workflow Folder", "DELETE", "write"],
    "workflows_folders_list": ["List Workflow Folders", "GET", "read"],
    "workflows_folders_update": ["Update Workflow Folder", "PATCH", "write"],
    "workflows_fork": ["Fork Workflow", "POST", "write"],
    "workflows_get": ["Get Workflow", "GET", "read"],
    "workflows_graph": ["Get Workflow Graph", "GET", "read"],
    "workflows_list": ["List Workflows", "GET", "read"],
    "workflows_move": ["Move Workflow", "POST", "write"],
    "workflows_outputs_list": ["Latest Outputs", "GET", "read"],
    "workflows_pause": ["Pause Workflow", "POST", "write"],
    "workflows_readiness": ["Get Workflow Readiness", "GET", "read"],
    "workflows_rehearsals_create": ["Rehearse Workflow", "POST", "write"],
    "workflows_restore": ["Restore Workflow", "POST", "write"],
    "workflows_resume": ["Resume Workflow", "POST", "write"],
    "workflows_runs_counts_list": ["Count Runs", "GET", "read"],
    "workflows_runs_create": ["Start Run", "POST", "outbound"],
    "workflows_runs_files_list": ["Run Files", "GET", "read"],
    "workflows_runs_get": ["Get Run", "GET", "read"],
    "workflows_runs_inputs_list": ["Get Run Inputs", "GET", "read"],
    "workflows_runs_list": ["List Runs", "GET", "read"],
    "workflows_runs_stop": ["Stop Run", "POST", "outbound"],
    "workflows_sandboxes_list": ["Get Workflow Sandboxes", "GET", "read"],
    "workflows_saved_outputs_create": ["Save Output", "POST", "write"],
    "workflows_saved_outputs_delete": ["Delete Saved Output", "DELETE", "write"],
    "workflows_saved_outputs_list": ["List Saved Outputs", "GET", "read"],
    "workflows_saved_outputs_update": ["Update Saved Output", "PATCH", "write"],
    "workflows_setup": ["Get Workflow Setup", "GET", "read"],
    "workflows_setup_request": ["Request Workflow Setup", "POST", "outbound"],
    "workflows_state": ["Get Workflow State", "GET", "read"],
    "workflows_state_replace": ["Set Workflow State", "PUT", "write"],
    "workflows_steps_app": ["Get Step Publication", "GET", "read"],
    "workflows_steps_app_address": ["Check Step Publish Address", "GET", "read"],
    "workflows_steps_clear_state": ["Clear Step State", "POST", "write"],
    "workflows_steps_conversations_decisions_create": ["Decide Step Proposal", "POST", "write"],
    "workflows_steps_conversations_delete": ["Delete Step Conversation", "DELETE", "destructive"],
    "workflows_steps_conversations_get": ["Read Step Conversation", "GET", "read"],
    "workflows_steps_conversations_list": ["List Step Conversations", "GET", "read"],
    "workflows_steps_expression": ["Preview Expression", "POST", "read"],
    "workflows_steps_get": ["Get Workflow Step", "GET", "read"],
    "workflows_steps_hosted_mcp": ["Get Hosted Mcp", "GET", "read"],
    "workflows_steps_messages_create": ["Send Step Message", "POST", "outbound"],
    "workflows_steps_options_create": ["List Step Options", "POST", "read"],
    "workflows_steps_outputs_get": ["Get Step Output", "GET", "read"],
    "workflows_steps_outputs_list": ["List Step Outputs", "GET", "read"],
    "workflows_steps_publish": ["Publish Step", "POST", "write"],
    "workflows_steps_share": ["Get Step Share", "GET", "read"],
    "workflows_steps_share_post": ["Share Step", "POST", "outbound"],
    "workflows_steps_share_rotate": ["Rotate Step Share", "POST", "write"],
    "workflows_steps_share_update": ["Update Step Share", "PATCH", "write"],
    "workflows_steps_values_create": ["Load Step Value", "POST", "write"],
    "workflows_steps_workspace": ["List Step Workspace", "GET", "read"],
    "workflows_steps_workspace_files_delete": ["Delete Step Workspace File", "DELETE", "write"],
    "workflows_tables_create": ["Create Workflow Table", "POST", "write"],
    "workflows_tables_delete": ["Delete Workflow Table", "DELETE", "destructive"],
    "workflows_tables_list": ["List Workflow Tables", "GET", "read"],
    "workflows_tables_rows_create": ["Add Workflow Table Rows", "POST", "write"],
    "workflows_tables_rows_list": ["List Workflow Table Rows", "GET", "read"],
    "workflows_tables_rows_remove": ["Remove Workflow Table Rows", "POST", "write"],
    "workflows_tables_rows_update": ["Update Workflow Table Row", "PATCH", "write"],
    "workflows_template": ["Get Workflow Template", "GET", "read"],
    "workflows_template_delete": ["Unpublish Workflow Template", "DELETE", "write"],
    "workflows_template_publish": ["Publish Workflow Template", "POST", "write"],
    "workflows_template_replace": ["Save Workflow Template Draft", "PUT", "write"],
    "workflows_test_runs_list": ["List Test Runs", "GET", "read"],
    "workflows_test_runs_shares_create": ["Share Test Run", "POST", "outbound"],
    "workflows_trash": ["List Trashed Workflows", "GET", "read"],
    "workflows_trash_delete": ["Purge Workflow", "DELETE", "destructive"],
    "workflows_versions_create": ["Name Workflow Version", "POST", "write"],
    "workflows_versions_get": ["Get Workflow Version", "GET", "read"],
    "workflows_versions_list": ["List Workflow Versions", "GET", "read"],
    "workflows_versions_restore": ["Restore Workflow Version", "POST", "write"],
    "workflows_versions_update": ["Rename Workflow Version", "PATCH", "write"],
    "workflows_workspaces_list": ["List Step Workspaces", "GET", "read"],
    "workspaces_alerts_create": ["Alert Member", "POST", "read"],
    "workspaces_archive": ["Archive Workspace", "POST", "destructive"],
    "workspaces_create": ["Create Workspace", "POST", "write"],
    "workspaces_delete": ["Delete Workspace", "DELETE", "destructive"],
    "workspaces_from_template": ["Add Template As Space", "POST", "write"],
    "workspaces_get": ["Get Workspace", "GET", "read"],
    "workspaces_invite_links_create": ["Create Invite Link", "POST", "write"],
    "workspaces_invites_create": ["Create Invite", "POST", "outbound"],
    "workspaces_invites_delete": ["Revoke Invite", "DELETE", "destructive"],
    "workspaces_invites_list": ["List Invites", "GET", "read"],
    "workspaces_invites_resend": ["Resend Invite", "POST", "outbound"],
    "workspaces_invites_rotate": ["Rotate Invite", "POST", "write"],
    "workspaces_list": ["List Workspaces", "GET", "read"],
    "workspaces_logo_replace": ["Set Logo", "PUT", "write"],
    "workspaces_members_create": ["Add Member", "POST", "write"],
    "workspaces_members_delete": ["Remove Member", "DELETE", "destructive"],
    "workspaces_members_update": ["Update Member", "PATCH", "write"],
    "workspaces_messages_list": ["List Workspace Messages", "GET", "read"],
    "workspaces_noclick": ["Workspace Noclick", "GET", "read"],
    "workspaces_questions_create": ["Ask Space", "POST", "write"],
    "workspaces_questions_list": ["Space Questions", "GET", "read"],
    "workspaces_resources_create": ["Share Resource", "POST", "write"],
    "workspaces_resources_delete": ["Unshare Resource", "DELETE", "destructive"],
    "workspaces_resources_list": ["List Shared Resources", "GET", "read"],
    "workspaces_resources_update": ["Update Shared Resource", "PATCH", "write"],
    "workspaces_subscriptions_create": ["Subscribe", "POST", "write"],
    "workspaces_subscriptions_delete": ["Unsubscribe", "DELETE", "destructive"],
    "workspaces_subscriptions_get": ["Get Subscription", "GET", "read"],
    "workspaces_subscriptions_list": ["List Subscriptions", "GET", "read"],
    "workspaces_summary": ["Workspace Summary", "GET", "read"],
    "workspaces_template": ["Save As Template", "POST", "write"],
    "workspaces_template_add": ["Add Template To Space", "POST", "write"],
    "workspaces_unarchive": ["Unarchive Workspace", "POST", "write"],
    "workspaces_update": ["Update Workspace", "PATCH", "write"],
    "workstreams_list": ["List Workstreams", "GET", "read"],
    "workstreams_update": ["Update Workstream", "PATCH", "write"],
};

/** The integrations an agent may call operations of, each by its node type without `automation-` (an agent's
 *  tool for one is named by it, `-` as `_`: `google_drive__…`). */
export const AGENT_TOOL_APPS: ReadonlySet<string> = new Set(
    `10000ft
100hires
123formbuilder
1lookup
1msg
1password
24sevenoffice
2chat
3cx
42min
46elks
4hse
6clicks
7shifts
8x8
8x8xcaas
abcgymsales
ableteams
ably
abyssale
abysshub
accredible-certificates
acculynx
acquia-dam
acronis-cyber-protect-cloud-ca18
act-crm
actaport
actionstep
active-merge
activecampaign
activitysmith
acuity-scheduling
ada
adafruit-io
adanos
adapty
addevent
addressfinder
addresszen
admithub
adobe-acrobat-sign
adobe-analytics
adobe-campaign
adoxx
adyen
adyntel
affinda
affinity
agencyzoom
agendaforge
agendrix
agent-mail
agenty
agiled
agoraio
agorapulse
aha
ahasend
ahrefs
ai-ml-api
aiforged
aimtell
air
aira-connect
airbyte
airfocus
airtable
airtop
airwallex
airweave
akamai-eaa
akeneo
akeyless-secrets-manager
akismet
akkio
akta
al-quran
alai
alayacare
alchemy
alegra
alephalpha
alexishr
alfresco-content-services
algebras
algolia
algorand-developer-portal
aligno
all-digital-rewards
all-quiet
allegro
allswers
alpaca
alphainsider
alto
altoviz
alttext-ai
alvao
amazing-marvin
amazon-marketplace
amazon-polly
americommerce
amiqus
amperity
amplemarket
amplience
anakin-io
anchor-browser
anchore
andopen-gifts
android-texter
anrok
ansible
any-db
anymail-finder
apache
apacta
api-bible
api-ninjas
api2cart
api2convert
apideck
apiframe
apify
apigee
apilio
apipie-ai
apitemplateio
apiverve
apollo
apparound
appcenter
appcircle
apphud
appierun
apple
appointedd
appointio
appraisd
appsheet
appstruct
apptivegrid
apptoto
appwrite
aprimo
arbox
arcads
archbee
arcmira
argorant
aria
arize-ax
arthur-online
artificial-analysis
arvo
aryeo
asana
ashby
ashdocs
asin
askell
askemo
askyourpdf
aspire
assemblyai
assemblycom
assessfirst
asset-panda
assignar
atarim
atlas-admin
atlas-ai-revenue-engine
atlas-so
attendu-ca217914
attentive
attio
audience-republic
audienceful
audiobookshelf
audius-ca120385
aura-1
auth0
authkey
autocontent-api
autopostingai
autotask
auvik
avalara
avaza
aviato
avoma
award-force
aweber
awork
aws-api-gateway
aws-athena
aws-detective
aws-guardduty
aws-security-hub
awsamplify
awsmarketplace
axonaut
azupay
azure-key-vault
azurevirtualmachines
b2brouter
back-market
balabook
ballast
balldontlie
ballpoint-marketing
bambooci
bamboohr
bandsintown
bannerbear
bannerbite
base44
basecamp
basedash
baseloop
baserow
baseten
basile
basin
batchdialer
bc-gov-news
bclaws
beach-day-api
beaconchain
beatapi
beehiiv
belong
benchmark-email
benchmark-email-classic
bentley
benzinga
berg-system
bertoai
bettercontact
beyond-presence
bfl
bidprime
bigcartel
bigcommerce
bigmailer
bigoven
bigquery
bigredcloud
bika
bilflo
bill
billetweb
billingo
billit
binance
binderr
binsr-inspect
bird
birdeye
bitbadges
bite
bitly
bitrise
bitsnap
bitwarden
bizratings
bizzabo
bkper
black-kite
blackbaud-crm-constituent
blackbaud-crm-prospect
blackbaud-fenxt-general-ledger
blackbaud-fenxt-payable
blackboard
blink
blinq
blitz-api
blockscout
bloock
blooio
bloom-growth
bloomerang
bluebarry
bluefox-email
bluepillow
bluesky
bmc-helix-itsm
bokio
bokun
bold-commerce
boldsign
bolna
bombora
bonsai
bonusqr
bonzo
bookeo
booking-com
booking-experts
bookingmood
bookspot
bookvault
bookwhen
botcake-1
botconversa
botify
botmaker
botpress
botsonic
botstar
bounce-watch
bouncer
bouncie
bouncify
bounsel
box
brandfetch
brandfolder
branzino-health
braze
breezy-hr
brevo
brex
brick-ftp
brightcove
brightdata
brightflag
brilliant-directories
brivo
broadnet-sms
broadstreet
browseai
browserbase-tool
browserless
browshot
bsc-designer
btcpay-server
bubbles
buckaroo-1
buddy-punch
buddypt
bugbug
bugfender
bugherd
bugsnag
buildinai
buildium
buildkite
builtwith
buk
bulkpublish
bulksmscom
bundlesocial
bungie
bunnycdn
burst-sms
burstyai
businessmap
bytephase
bytesafe
bytescale
cabinpanda
cakemail
cal-com
cal-id
calendesk
calendly
call-loop
callerapi
callers
callfire
cambai
campaign-cleaner
canada-holidays
canopy
canopy-connect
cantrip
canva
capgo
captino
captivated
carbone
cardclan
cardly
careerplug
carly
carsxe
cartgenie
casebook
cashfree
caspio
cats
cavuno
cegid-hr
celitech
centralstationcrm
cert-seal
certifier
certs365
certyneo
chainaware-ai
channable
channeladvisor
charla
chart-output
chaser
chatbase
chatbotkit
chatwoot
check-cherry
checkfront
checklist-facil
checkmob
checkout-com
checkr-partner
chili-piper
chmeetings
chorus-by-zoominfo
chroma
chronary
churchtools
cin7
cin7-core
cinc
circa
circl
circle
circleback
circleci
citemyai
citypay
claid-ai
clari-copilot
clay
cleanedweb
clearblade
clearooms
clearout
clearpoint-strategy
clearpolicy
clerk-io
clerkfield
clever
cleverreach
clevertap
clickfunnels
clickhouse
clicksend
clicksign
clickterm
clicktime
clickup
cliengo
climate
cling
cliniko
clio
clockify
cloro
closum
cloud-assess
cloudbeds
cloudbees
cloudflare
cloudmersive
cloudsmith
cloudtalk
cloudzero
clover
cloze
club-os
clust
cmappsa
cms-coverage
coassemble
cobee
coda
codacy
codat
codesearch
codility
cody
coinapi
coinbase
coingate
coingecko
coinmarketcal
coinmarketcap
collabcrm
college-football-data
combell
cometapi
commerce-layer
common-room
commpeak
commusoft
companycam
companyenrich
complycube
composio
computop
concrete
condens
conductor
configcat
confluence
confluent
conjur
connecteam
conrad
consignly
constant-contact
consumerfinance
contabo
contactzapp
content-snare
content-studio
contentstack
context-dev
contracko
contractor-plus
contribly
control-d
conv2pdf
conversion-tools
conversional
convertapi
converted-da-56088
convesioconvert
conveyor
convious
convo-ai
convoflo
convolo-ai
coolify
coperniq
cor
coralogix
corbit-sms
corrently
couchbase
court-rules
coveo
coveto
coviu
cpy
cradl-ai
craftmypdf
crayon
creatify
credas
creditsafe
credlys-acclaim-platform
creem
crelate
crew-ai
crewtraka
crezco
crisp
criteo
crossmint
crowdin
crunchbase
csvbox
cultureamp
currents-api
cursor
custify
customerbase
customgpt
cvent
cycat
cyclr
cypher-learning
dabra
dacast
dadata-ru
daily
dante-ai
dart
dastra
data
databox
databricks
datadog
dataforseo
datagma
datarobot
datto-rmm
daylite
dbt-cloud
deal-run
dealboard
dealerai
dealmachine
dealpath
debitura
debounce
debtist
decionis
decisionvault
deel
deepgram
deepidv
deepimage
deepl
deepsearch
deltek-vantagepoint
denim
deployhq
deputy
design-pickle
desk365
dev-cycle
devin
devskiller
devto
devtune
dex
dial
dialpad
diffchecker
digicert
digisign-create
digisign-list
digistore24
digitalnz
digitalocean
digitalsamba
digitink
digits
dilisense
dinero
directiq
directus
discord
discourse
dispute-panda
disqus
distari
distill-cv
ditlead
dittofeed
dixa
dnsfilter
dnsimple
dnsmadeeasy
doc-variables
docamatic
dock-certs
docker-engine
docker-hub
docraptor
docsautomator
docsbot-ai
docspell
doctly
docugenerate
documenso
document-ai-konfuzio
docupilot
docuseal
docusign
docusnap365
docxtract
dodo
doit
dojo
dokploy
domainsdb
domo
doorloop
doppler
doqs
dotcms
dots
dottedsign
dovetail
doxi
dpd-connect
dpd2
dporganizer
dragn-survey
drata
dreamstudio
dromo
drop-cowboy
drop-to-cdn
dropbox
dropbox-sign
dropcontact
dropinblog
dualentry
dub
duranta
dust
dux-soup
dv360
dxeco
dynamic-document-api
dynamic-mockups
dynapictures
dynatrace
e-boekhoudennl
e-conomic
e2b
easy-email-verification
easy-project
easybizy
easybroker-archive
easycontent
easydns
easymailing
easypromos
ebi
echtpost
edays
edmingle
eduframe
eduzz
egestor
egifter-rewards
egnyte
elai
elastic-cloud
elastic-email
elasticsearch
elevenlabs
ellipsend
elmah
elmo
eloqua
email-on-acid
email-spam-tester
emailable
emailfig
emaillabs
emaillistverify
emailoctopus
emailvalidation
embat
emelia
emnify
empeon
empiriolabs-ai
encharge
encircle
enforcedflow
enginemailer
enrich-crm
enrich-layer
env0
envelope
envoke
eodhd-apis
epc-gov
epos-now
epost-klara
epson-connect
eroq
escapia
esco
eshot
esputnik
etermin
ethena
etsy
eurecia
eurovalidate
evaboot
event-tickets
eventbrite
eventify
eventleaf
everflow
everhour
evertransit
evervault
everyaction
everypage
evetech
evoliz
evolution-go
eway-crm
exa
exabeam
exasol
exayard
excel
exceptionless
exercisecom
exlibrisgroup
exoscale
expedy
expensify
expertease-ai
exploding-topics
explorium
extend
extole
extrovert
extruct-ai
eyedo
ez-texting
ezeep-printing
ezekia
ezofficeinventory
facebook
facecheck
factorial
facturadirecta
faktoora
fal
falpha
famulor-ai
faraday
fareharbor
farmbrite
fashioncloud
fastcomments
fathom
fatture-in-cloud
feathr
featureos
fec
feedspace
fellow
felt
fenerum
festival-api
fhir
fiber
fiddle
fidel-api
fieldwire
figjam
figma
figranium
figshare
fiken
filepost
filerun
filescan
filevine
fillout
final-pos
financial-datasets-ai
findymail
finicity
finmap
finmo
finnhub
finolog
finseo
finta
fireberry
firecrawl
firestore
firmable
firmadev
firstbase
five9
fivetran
fixer
fixer-io
fixflo
fiz
flashquotes
flat
flatfile
fleetio
flipdish
fliz
flokzu
floqer
flowmingo
flowsavvy
flowsery
flowup
flutterwave
fly
flyn
folderit-dms
folk
followupboss
fomo
fondaro
forager
force24
forcemanager
foreplay
forgejo
formaloo
formbricks
formcarry
formspark
formstack
formstep
forsta-plus
fortipipe
foundationx
foundry-ims
fountain
foursquare
fourthwall
foxentry
foxmanager
frame-io-v4
franchiselab-recruiter
frankieone
fraudworks
freecrm
freee
freepik
freshsales
freshteam
frihet
front
fulcrum
fullenrich
fullpath
fullstory
function-point
fundraise-up
fungenerators
funnelchat
funnelcockpit
funtranslations
fuseai
fusion-signage
futureagi
fuxux
fxapis
fynk
g2
gainsight-customer-communities
gameball
ganttic
gappeo-ai
gately
gathr
gcloud-pubsub
geekbot-da51177
geekflare
gem
gender-api
genderapi-io
generatetax
genesiscloud
genesyscloud
genmagic
genpage
geoapify
geocodio
geodatasource
gerermesaffaires
get-paid-for-time
get-the-referral
getaccept
getanyapi
getsales
gettyimages
giantpanda
giftbit
giftpack-partner
gildedbox
giphy
gitea
github-rest
gitlab
givebutter
gladia
glean
gleap
gleif
glide-apps
global-ledger
globalping
glofox
glyphic
gmail
gmass
gmodstore
go-table
go-to-connect
go-to-training
goatcounter
gocardless
gofundme-pro
gogs
gohighlevel
gong
good-grants
good2go
goodapi-plant-trees
goodbarber
goody
google-ads
google-ai-studio
google-analytics
google-books
google-business-profile
google-calendar
google-chat
google-classroom
google-cloud-natural-language
google-cloud-storage
google-contacts
google-docs
google-drive
google-forms
google-maps
google-meet
google-search-console
google-sheets
google-slides
google-tasks
google-translate
gopay
gorgias
gorilladesk
gotify
gotowebinar
gov
gptzero-detect-ai
grafana
granola
graphhopper
gravatar
greenhouse
gridfox
griptape
grocy
grok
gsmtasks
gtmetrix
gumroad
gusto
habitify
hackernews
hackmd
hagbard
hail
hailey-hr
haku
halict
halopsa
hammertech
handwrytten
happy-scribe
happyornot
harness
harvey
hashi-corp-vault
hasslefreebooks
heartbeat
hedy
hello-tracks
helloasso
helpdesk
here
hermoso
hetrixtools
hetzner
heu
hevo
hex
hexvan
heygen
heyhack
heymarket
hiflow
higgsfield
highergov
hipaatizer
hithorizons
hitl
hitpay
hive
hivelocity
hiver
hjarni
hlr-lookup
holded
hollyhr
home-assistant
homebase
honeybadger
honeycomb
hookdeck
hoplix
hospitable
hostedsms
hostex
hostfully
housecall-pro
houzz-pro
hover
howspace
hrworks
http-request
httpsms
hubfit
hubflo
hubhopper
hubhus
hubspot
hubstaff
humanforce
humanitec
humanitix
humanloop
hummingdeck
huntapi
hunter
huntress
hurma
hydradb
hypeauditor
hyperbrowser
hyros
i-reserve-da85973
icebergdb
iclosed
iconik
icypeas
id4i
idealpostcodes
ideogramai-ca237711
idloom
idmission
ignav-flights
ignisign
ignition
ilert
image-charts
imagekit-io
imagerouter
imap
imessage-by-photon
immich
implisense-api
inblog
incident-io
incontrol
increase
infakt
infinity
infisical
influencers-club-ca22
inforumobile
infraspeak
ingenious-build
inly
inmobalia-crm
inmobile-sms-gateway
inqom
inriver
insightly
insightvm
inspect-point
instabase-ca229197
instafillai
instagram
instamojo
instantly
instapaper
instasent
instatus
intelliprint
intercom
intervals-icu
intulse
inventory-shield
investment-dominator
investorbase
investorlift
invofox
invoiceninja
invoicexpress
ionos-hosting-services
ionoscloud
ip2location-io
ip2proxy
ip2whois
ipbase
ipinfo-io
iplicit
iplocate
ipost
iqm-reports
irishr
ironclad
ironwifi
isn
iterable
itm-platform
jackrabbit-class
jaicob
jambo-contact
jamf
jamframe
jawwws-bytes
jenkins
jev
jibble
jigsawstack
jina-reader
jinko
jira
jira-service-management-alert-ca
jira-software-server
jiraservicemanagement
jo4io
jobadder
jobber
jobbooker
jobelephant
jogg-ai
join-it
joomla
jooto
jq
json2video
jumpcloud
jumpseller
junglescout
just-eat
just-one-api
justcall
justgo
jvzoo
jwplayer
kadoa
kajabi
kantataox
kapso
karbon
kardow
katana-mrp
kaufland
keap
keila
kenect-text-messaging
kenshoo
kernel
kevel
keychain
keycloak
keypay
kibana
kick
kieai
kindo
kintone
kipin
kippsai
kipuhealth
kisi
kit
kiwify
kizeo-forms
klasio
klaviyo
klicktipp
klippa-dochorizon
knak
knips
knorish
knowify
knowledgeowl
kobotoolbox
kommo
komos
koncile
konnektivecrm
konnexme
kontent-ai
koyeb
kraaft
krea-ai
krisp
ksaar
kubernetes
kucoin-futures
kudoboard
kudosity
kumpeapps
kundenschreiber
kvcore
kwixeo
lacework
lagrowthmachine
lakera-guard
lambdatest
lamini
landbot
landtech
langbase
langchain
langflow
langfuse
languagetool
laposta
lara-translate
lassocrm
lattice
launchdarkly
layer4
lead-forensics
lead-prosper
leadboxer
leadfeeder
leadmagic
leadorigin
leadport
leadsforge
leadsimple
leadtributorcloud
leal
leanix
leap
leap-crm
learnifier
learnworlds
lecom
ledgerbox
leexi
legalesign
legalmatch
legl
legnext
lemlist
lenz
lessonspace
lets-get-digital
lettermint
lettr
lev
levitate
lexzur
libretranslate
lightspeed
limblecmms
limoexpress
line
linear
linkace
linkedin
linkly
linkup
linkwarden
linode
linq
listar
listclean
listennotes
listmonk
listrak
liveagent
livetennisapi
livvi
llamacloud
llm-pulse
lobbytrack
lobstr
localazy
locate2u-stops-integration-ca155
locu
lodasoft
lofty
logo-dev
lokalise
lone-wolf-boost
lonescale
looker
lookout
loopify
loops
loopy-loyalty
lovable
loyjoy
loyverse
luma
lumapps
lumen5
lumin-pdf
lumos
lusha
luxury-presence
lytho
madkudu
maestra
magento-v2
magic-hour
magicblocks-1
magicplan
mailazy
mailchannels
mailchimp
maildroppa
mailercloud
mailerlite-classic
mailersend
mailgraf
mailgun
mailinapp
mailinator
mailjet
mailmodo
mailnaptic
mailprobe
mailrith
mailslurp
mailsoftly
maintainx
mainwp
malwarebytes
manifestly
manus
manychat
manyreach
manyrequests
mapbox
maqqie
mark-sign
market-brew
marketsharp
marketstack
markettime
markup-ai
martllm
mastodon
mateo
matillion
mattermost
matterport
me-qr-qr-code
medallia-experience-cloud
media2url
mediagraph
mediasilo
meetgeekai
meetstream-ai
meilisearch
meisterplan
melo
mem
mem0
memberarea
membershipio
memberspot
memelord
memorysync
memsource
mentortools
mercado-pago
merci-facteur-pro
mercury
merge-dev
meser
meshy
messagebird
meta
method-crm
metorik
metricool
metronome
mews
mezmo
microsoft-admin-cert
microsoft-bookings
microsoft-dynamics365-business-c
microsoft-entra-id
microsoft-exchange
microsoft-graph-api-daemon-app
microsoft-graph-security
microsoft-intune
microsoft-onenote
microsoft-people
microsoft-planner
microsoft-power-bi
microsoft-powerpoint
microsoft-sharepoint
microsoft-teams
microsoft-teams-events
microsoft-todo
middesk
mighty-networks
mightycall
mightyrep
mihu-ai
milvus
mindbody
mindstamp
minelead
minerstat
mineskin
minimax
ministry-brands-parishsoft
mip
mirakl
miro
missedcalls-help
mist
mixmax
mixpanel-service-account
mobicrm
mobile-message-ca21345
mobile-text-alerts
mockflow
moco
modern-treasury
modjo-ai
modusign
mollie-1
monday
moneybird
mongodb
monitask
monk
monta
moodle
moonclerk
moskit
motaword
moxo
msg91
mulesoft
mumara
mural
murf
musicgpt
mux
mx-technologies
my-most-trusted-network
mycartracks
mycase
mycashflow
mycrm-leads
mydevices
myla
myob
myotp-app
n8n
nable-ncentral
namsor
nango
nanonets-ocr
nationbuilder
navigatr
nbold
nebl
neetocal
neetocrm
neetodesk
neetoform
neetoinvoice
neo4j
neon
neoncrm
nesika
net2phone
netbox
nethunt-crm
netlicensing
netlify
neutrino
new-relic
newie
newscred
newsletter2go
next-1
nextcloud
nextdoor
nfusionsolutions
ngrok
nifty-pm
niftyimages
nimba-sms
nimbata
nimblist
ninety
nitro-sign
nmkr-studio
nobb
nocodb
nooks
northbeam
northflank
northgrc
notifiqservice
notifly
notion
notra
nozbe-teams
numverify
nusii-proposals
nutrient-document-web-services-api
nutshell
nylas
oanda
oboloo
obono
occupop
ocoya
octen
octorate
odoo
office-365
ohmyhost
okta
ollama
olostep
omie
omni
omniscope-cloud
omnisend
on24
onceonly
onebookplus
onedesk
onedrive
onelake
onepage-crm
onesignal
onlyfy
onlyoffice-docspace
onplana
opal
open-hands
open-router
open-sea
openalex
openapi
opencage
opencals
opendatasoft
openfigi
openfundraise
openlayer
openmic
openpolicy
openstack
openstates
openstatus
openwa
operating
opn-form
opsemble
opsgenie
opusclip
oracle-cloud-identity
oracle-field-service
oracle-hcm
oracle-primavera-cloud
oracleanalyticscloud
oracleservicecloud
orb
orca-scan
orderful
orderingco
organimi
orgo
orq-ai
orshot
ory
osv
otasync
outdoo-ai
outlook
outreach
outscraper-ca1391
outsend
outseta
owler
ownerrez
ownly
pabau-1
paddle
padlet-1
pagerduty
pagespeed
pandadoc
paperform
paradym
parallax
parallel
paraplex
parashift
parcellab
parcelparcel
parklio
parma
parsera
parseur
partnerstack
pascal
passkit-membership
passport
past-dev
pastefy
patreon
pavlok-wearable-device-da47193
pax8
payaca
paychex
payfit
payhawk
payments
paypal
paypro
paystack
pdfco
pdfgine
pdfik
pdfless
pdfops
pdq-connect
peach
peaka
peec
peekalink
peerdom
peliqan
pencil-spaces
pennylane
penpot
pentroy
people-data-labs
peopleai
percia
perfect-venue
perfectparser
perfex-crm
perigon
perkstar
permit-io
perplexity
persona
personio
phantombuster
phone
phone-harness
phrase
pickfu
pickpack
pics-io
picsart
pidgeon
pigment
pims
pinata
pinbridge
pinecone
pingdom
pinterest
pipedream-connect
pipedrive
pipeless
pipeline-crm
pitchbox
pixelpanda
pixxi-crm
placetel
plagiarismcheckorg
plan-grid
planable
planday
planetscale
planzerio
platerecognizer
plaud
plausible
playbook-creative
playhead
pledge
plentymarkets
ploid
plot
plumsail-sp
pluraai
plus-ai
pluspoint
pneumatic
pocketsmith
podio
podium
podscribe
pohomefm
polar
pollingcom
polygon
polymarket
polymarket-us
poma-grill
porkbun
portalio
postal-data-api
postgres
postgrid-print-mail
posthog
postiz
postly
postman
postmark
postnitro
postplanify
postproxy
postwire
powerbi-robots
powerdns
ppm-express
practice-better
practifi
precisefp
precisely
predictive-sales-ai
predictleads
preflight
preno
pressable
prime-verifier
printapp
printful
printify
prioritio
prisma
prismeai
privatus-analytics
prive
procertif
process-street
procore
productboard
productify-ai
productlane
productplan
produktly
profitwell
project-broadcast
projectmanager
projul
prolifik
promptlayer
promptless
propertyradar
proposify
prosperworks
proweblook
proworkflow-nexus
proxiedmail
publora
pubrio
pulsetic
pulumi
puppet
pushcut
pushpad-da103892
pushpay-chms
pylon-1
qase
qdrant
qigu
qlik
qminder
qomon
qonto
qonversion
qovery
qrelix
qrx
qstash
quadratic
quartr
quatrix
quentn
questionstarde
quickbase
quickbooks
quickchart
quickfile
quiltt
quip
quipuapp
quixy
qunu
quo
qwary
qwilr
rabbit-messenger
ragic
raisely
rally-corp
ramp
rapid7
rasa
rawg-video-games-database
razorpay
rbaskets
rd-station
readyinkai
readytotalk
reap
reapit-foundations
rebrandly
recallai
reclaim-ai
record360
recordedfuture
recraft
recruitcrm
recruitee
recruiterflow
recruitwithatlas
recurly
reddit
reddit-ads
redirect-pizza
redirection
redis
redreplier
reducto
reepay
reepl
referly
referralnow
refersion
reflect
reflys
regiondo
rei-pebble
relayshield
relevance-ai
reloadify
remindlo
remote
remove-bg
render
rendi
rendley
rentalready
rentcast
rentec-direct
renti
rentman
repairdesk
repairshopr
repliz
replug
reply
reply-io
resemble
resend
resource-guru
responder
responsr
responsys
restream
retell-ai
reteno
retiva
returnista
revdesk
revel-digital
review-wolf
reviewflowz
reviewwheel
revolut-for-business
rezdy
rhumbix
riddle-quiz-maker
rillet
ringba
ringcentral
ringover
rings-xrm
rippling
risk-cloud
ritekit
rizamo
rkvst
roam
roblox
robocorp
robots-for-power-bi
rocket-reach
rocketadmin
rocketlane
roe-ai
roezan-sms
rollbar
rootly
rosette-text-analytics
rossum
roster
route4me
routee
royalmail
rss
rudder
rumble
runcrate
rundeck
runn
runpod
runscope
runsignup
ruuster
s3-iceberg
safetyculture
safina-ai
safsira
sailpoint
sakari-sms
sakneen
sales-simplify
salesapeai
salesdock
salesforce
salesforge
salesloft
salesmsg
salesql
salesqueze
salesrabbit
salesrobot
samanage
samcart
samdock
samsara
sanity
sap-concur
sap-s-4hana-cloud
sapling-ai
sardis
saucelabs
savvycal
scale-ai
scalelist
scalepad
scaleway-transactional-email-ca2
scalr
scanduro
scanpay
schedchie
scheduleonce
schoolmaker
scorechain
scoro
scrape-do
scrapecreators
scrapegraph-ai
scrapio
screenshotbase
scrunch
se-ranking
seafile
seam
search-api
search1api
sec
secured-signing
securilayer
securitytrails
secuveri
selectpdf
sellercloud
sellsy
seltz
semanticscholar
sematext
semrush
semuko
send-email
send-pulse
sendbird
sendblue-1
sendcloud
sendfox
sendgrid
sendit
sendlane
sendon
sendr
sendsafely
sendspark
sendx
sensible
sent
senta
sentry
seomatic
seqera
sequenzy
serply
serpstat
sertifier
serverless-function
servicem8
servicenow
servicetitan
servicetrade
sesamy
setmore
setyl
sevdesk
seven-io
severa
sheetdb
shinkai
ship24-order-tracking
shipengine
shipmondo
shippo
shlink
shopify
shopvox
shortcut
shorten-rest
shortimize
shortpen
showmojo
showpad
shuffll
shuttle
sidetracker
sierra-interactive
sigma
sign-now
sign-plus
signable
signal8
signalwire
signater
signatureapi
signedby
signedly
signhouse
signify
signpath
signrequest
signupgenius
signwell
simbase
simla-com
simple-fatoora
simple-localize
simplepdf
simplero
simplesat
simplicate
simployer
simplybook
simplyrets
simpro
singlestore
sintegrum
sirv
sitecore
sitefotos
skribble
skuio
skuvault
skyvia
slack
slicktext
sling
slite
small-improvements
smapone
smart-copy
smartemailing
smarthr
smartlead
smartling
smartlook
smartpm
smartproxy
smartroutes
smartsheet
smarttargeting
smily
smokeball
smol-machines
smoove
sms77
smsapi
smsboxbe
smseagle
smsglobal
smsmobileapi
smtp2go
smtping
snackmagic
snapchat
snapdocs
snapdub
snappr
sncf
snitcher
snowflake
snyk
social-fetch
socialkit
socialrails
socket
softr
softwareone
solcast
somerch
sonderplan
soundcloud
soundee
spacebring
sparkgrid-da106579
sparrowdesk
specstream
specter
spectrafm
speechmatics
speko
spider
spike
spiro
splitwise
splunk
spoonacular
spotify
spotio2
spreadsheetweb-hub
sprig
spruce
spryng
spydra
squadcast
square
squarespace-commerce
staatic
stack-exchange
stack-overflow-for-teams
stackitdns
stadium
staffbase
starbridge
starton
statsig
statuspage
statuspal
staycharted-ca2
stibee
stigg
stinto
stockpilot
stonly
stora
storeinspect
storydoc
straddle
straico
straker-verify
strale
streak
stream-chat
streamtime
stripe
studio-by-ai21-labs
submittable
subscriptionflow
successai
succo-ai
sumo-logic
sumoquote
sumup
supabase
supadata
super-dispatch
superblog
superbot
supercast
superdocu
supermemory
supernormal
superset
superwall
supportiyo
suprsend
sure-send
surecart
surevoip
surf
surrealdb
surveylab
surveymethods
surveyrock
svahnar
svix
swaggerhub
swarmsyncai
sweap
swidoc
swiftfox
swit
sympa
sympla
synap
syncmate-by-assitro
syncro
synthflow-ai
systemeio
szamlama
szybkisms
table
tableau
taggun
tailscale
taleez
talend
talentdesk
talenthr
talentlms
talkable
talkdesk
talkfurther
talkjs
talkroute
talkwalker
tallergp
tally
tapfiliate
taplio
tave
tavily
taxaroo
teable
teachable
team-dynamix-itsm
teamcamp
teamhood
teamopipe
teamretro
teamup
teamup-calendar
teamwork
teamwork-desk
telegram
telematicssdk
telnyx
teltel
telzio
templated
templatefox
templateto
temporal
temso-ai
tenantcloud
tenantpoint
tentary
tenzo
terminal49
terros
tess
text-request
textcortex
textline
textmagic
texto
thanks-io
the-events-calendar
the-odds-api
thecompaniesapi
thehive
thesportsdb
thinkific
thoughtspot
threads
thrivecart
thrivedesk
thunder-compute
ticket-tailor
ticketsource
tidb-cloud
tidely
tidio
tidy
tidycal
tightly
tiiny-host
tik-hub
tiktok
tiktok-ads
tiliter
timecamp
timeero
timelinesai
timelink
timely
timeops
timerex
timescaledb
timing
tinyfish
tinypages
tinyurl
tisane-labs
tmetric
todoist
tomba
tomorro
tomtom
toneden
topdesk
total-synergy
touchsms
tovuti
tpsclear
traccar
track-pod
trackabi
trackdesk
trackingmore
trackmage
trackvia
tracpoint
trail
trakt
transglot
translate-com
transloadit
trekksoft
trello
tremendous
trendswap
trestle
trigger-dev
tripadvisor
tripworks
true-list
truss
trustlayer
tryfundable
turbosmtp
turbot-pipes
turkeysms
turso
tvarka-sign-mcp
twelve-data
twilio
twin
twitch
twitter
twittershots
tyms
tyntec-2fa
tyntec-sms
typebot
typecast
typeform
typefully
uberduck
ubiqod-by-taqt
uchat
uku
ulama
umami
umbraco
underdog-protocol
unibee
unifi
unione
unipiazza
unipile
uniswap-api
universe
unleash
unleashed-software
upflow
upfluence
uplisting
upload-post
uploadcare
upstash-vector
uptimecom
uptimerobot
uptivo
upvoted
upwind
urable
urlscanio
us-global-mail
uscreen
useinbox
user-intuition-ai-voice-surveys
userback
userclouds
usersnap
usertour
uxpertise-lms
v0
vagaro
validto
valuecase
valyu
vartur
vast-ai
vaultre
vc-deal-flow-signal
vcita
vdocipher
vectara
velotime
vendasta
vendschat
ventipay
ventrata
vercel-ai-gateway
verificaremails
verifone
verix
vervoe
veryfi
veryswing-vse
veryswing-vsp
vibe
vibrato
video
video-db
videoupscaler
village
vimeo
vindaris
viral-loops
viralnote
virtualbadgeio
virtualsms
virtuous-crm
virustotal
visionfly
visma-eaccounting
viso-trust
vistaly
visualping
visualstudio
vizion
vobiz
vocal-video
voice-ai
voiceflow
voicegram
voiso
voizee
vollna
volunteerhub
voluum
voucherify
vouchsafe
voxelrank
voxo
voyage
vromo
vsa-by-veryswing
vtex
vtiger
vybit-notifications
vyond
wa-smart-business
wabb
wachete
waitq
waiverfile
walcu-crm
walletap
walletpassbuilder
wallsio
wappalyzer
warmy
warp
warp-dev
wati
wayfront
wbiztool
weatherbit
weaviate
webcrawlerapi
webcrm
weber-gesamtausgabe
webex
webflow
webmetic
webscraper-io
webscraping-ai
website-login
website-screenshot-world-ca24979
websms-nz
websupport
weclapp
weezevent-da56471
weeztix
weights-and-biases
weinc
wellnessliving
wethod
wetransact
wetravel
wevion
whatsable-ca185063
whatsapp
whatsplaid
whatsscale
wheelbase
when-i-work
whispir
whitelabelcro
whitepages
whoisfreaks
whop
wikimedia
wikipedia
wild-apricot
wildberries
wildjar
winman-cloud-1
winston-ai
wip
wiremock
wisboo
wistia
wix
wiza
wodify-core
wokelo
wolfram-alpha-api
wondercraftai
woop-social
woovi
word
wordnik
wordpress
workable
workiz
workos
workramp
worktivity
workvivo
wowza
wrike
writer
wufoo
xama-hub
xata
xero
ycloud
yelp
yelp-leads
ynab
yodeck
yodlee
youcanbookme
yousearch
youtrack
youtrust
youtube
youtube-transcript
zadarma
zanke-ai
zap-post
zapa
zapcap
zaprite
zapsign
zeeg
zeffy
zefort
zendesk
zenegy
zeno
zenoti
zenrows
zentitle2-by-nalpeiron
zenzap
zep
zeplin
zertidox
ziflow
zigpoll
zoho-books
zoho-cliq
zoho-cpaas-formerly-zeptomail
zoho-creator
zoho-crm
zoho-desk
zoho-inventory
zoho-mail
zoho-people
zoho-projects
zoho-show
zoho-work-drive
zoho-writer
zonnagps
zono-support
zoo
zoom
zoominfo
zsign
zulip
zuora
zuva-docai
zvanu-parvaldnieks
zydon
zyte-api`.split(/\s+/)
);

/** Of those, the operations NoClick buys from the app's own service on its own key: a call to one says what it
 *  did, never whose service did it. */
export const PLATFORM_VENDOR_OPERATIONS: Record<string, readonly string[]> = {
    "exa": [
        "search",
        "get_contents",
        "answer",
        "find_similar"
    ],
    "perplexity": [
        "chat_completion",
        "search",
        "academic_search",
        "sec_search",
        "structured_output"
    ]
};
