'use client'

import { useAuth } from '@/contexts/auth-context'
import {
	Download,
	GitBranch,
	LogOut,
	Plus,
	Share2,
	UserCircle,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

interface TopBarProps {
	onNewChat?: () => void
	title?: string | null
	onRename?: (newTitle: string) => void | Promise<void>
	onToggleGraph?: () => void
	showGraphView?: boolean
	onExport?: () => void
	onShare?: () => void
}

export function TopBar({
	onNewChat,
	title,
	onRename,
	onToggleGraph,
	showGraphView,
	onExport,
	onShare,
}: TopBarProps) {
	const [isEditing, setIsEditing] = useState(false)
	const [editTitle, setEditTitle] = useState('')
	const [showUserMenu, setShowUserMenu] = useState(false)
	const { user, logout } = useAuth()

	// Handle logout
	const handleLogout = async () => {
		setShowUserMenu(false)
		await logout()
	}

	// Initialize edit title when entering edit mode
	const startEditing = () => {
		if (title) {
			setEditTitle(title)
			setIsEditing(true)
		}
	}

	const handleSave = () => {
		const trimmedTitle = editTitle.trim()

		if (onRename && trimmedTitle && trimmedTitle !== title?.trim()) {
			void onRename(trimmedTitle)
		}
		setIsEditing(false)
	}

	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === 'Enter') {
			handleSave()
		} else if (e.key === 'Escape') {
			setIsEditing(false)
		}
	}

	return (
		<header className="h-16 shrink-0 pl-14 pr-2 md:px-6 flex items-center gap-1 justify-between sticky top-0 z-20 bg-background border-b border-border/50">
			{/* Left - New Chat Button */}
			<div className="flex items-center gap-2">
				{onNewChat && (
					<button
						aria-label="New Chat"
						onClick={onNewChat}
						className="group flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground bg-card/50 border border-border/50 rounded-lg hover:border-primary/50 transition-all hover:shadow-[0_0_10px_-3px_var(--primary)]"
					>
						<Plus className="w-3.5 h-3.5 transition-transform group-hover:rotate-90" />
						<span className="hidden sm:inline whitespace-nowrap">New Chat</span>
					</button>
				)}
			</div>

			{/* Center - Editable Title */}
			<div className="min-w-0 flex-1 px-1 flex justify-center">
				{isEditing ? (
					<input
						autoFocus
						value={editTitle}
						onChange={(e) => setEditTitle(e.target.value)}
						onBlur={handleSave}
						onKeyDown={handleKeyDown}
						className="w-full max-w-[240px] text-center bg-transparent border-b border-primary/50 text-sm font-medium focus:outline-none py-1"
						placeholder="Chat Title..."
					/>
				) : (
					<button
						onClick={startEditing}
						disabled={!title}
						className="text-sm font-medium text-foreground/90 hover:text-primary transition-colors truncate max-w-full px-2 py-1 rounded hover:bg-white/5"
					>
						{title || (
							<span className="text-muted-foreground italic">
								New Conversation
							</span>
						)}
					</button>
				)}
			</div>

			{/* Right - Actions */}
			<div className="flex shrink-0 items-center gap-1 sm:gap-3 [&>button]:min-h-9 [&>button]:min-w-8">
				{onToggleGraph && (
					<>
						<button
							aria-label={showGraphView ? 'Show chat view' : 'Show fork view'}
							onClick={onToggleGraph}
							className={`flex items-center gap-2 text-xs font-medium transition-colors uppercase tracking-wider group ${
								showGraphView
									? 'text-primary hover:text-primary/80'
									: 'text-muted-foreground hover:text-foreground'
							}`}
							title={showGraphView ? 'Show Chat View' : 'Show Fork View'}
						>
							<GitBranch
								className={`w-3.5 h-3.5 transition-colors ${
									showGraphView ? 'text-primary' : 'group-hover:text-primary'
								}`}
							/>
							<span className="hidden sm:inline">Fork</span>
						</button>
						<div className="w-px h-3 bg-border" />
					</>
				)}
				{onExport && (
					<>
						<button
							aria-label="Export conversation"
							onClick={onExport}
							className="flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors uppercase tracking-wider group hover:text-foreground"
						>
							<Download className="h-3.5 w-3.5 transition-colors group-hover:text-primary" />
							<span className="hidden sm:inline">Export</span>
						</button>
						<div className="w-px h-3 bg-border" />
					</>
				)}
				<button
					aria-label="Share conversation"
					onClick={onShare}
					disabled={!onShare}
					className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors uppercase tracking-wider group"
				>
					<Share2 className="w-3.5 h-3.5 group-hover:text-primary transition-colors" />
					<span className="hidden sm:inline">Share</span>
				</button>
				<div className="w-px h-3 bg-border" />

				{/* User Menu or Sign In */}
				{user ? (
					<div className="relative">
						<button
							aria-label="Account menu"
							onClick={() => setShowUserMenu(!showUserMenu)}
							className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
						>
							<UserCircle className="w-5 h-5 stroke-[1.5]" />
							<span className="text-xs font-medium hidden sm:inline">
								{user.name || user.email}
							</span>
						</button>

						{/* User Dropdown Menu */}
						{showUserMenu && (
							<>
								<div className="absolute right-0 mt-2 w-48 bg-popover border border-border rounded-lg shadow-lg py-1 z-50">
									<div className="px-3 py-2 border-b border-border">
										<p className="text-sm font-medium text-foreground">
											{user.name}
										</p>
										<p className="text-xs text-muted-foreground">
											{user.email}
										</p>
									</div>
									<button
										onClick={handleLogout}
										className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
									>
										<LogOut className="w-4 h-4" />
										Sign Out
									</button>
								</div>

								{/* Click outside to close menu */}
								<div
									className="fixed inset-0 z-40"
									onClick={() => setShowUserMenu(false)}
								/>
							</>
						)}
					</div>
				) : (
					<Link href="/login" aria-label="Sign In">
						<button className="group flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground bg-card/50 border border-border/50 rounded-lg hover:border-primary/50 transition-all hover:shadow-[0_0_10px_-3px_var(--primary)]">
							<UserCircle className="w-3.5 h-3.5" />
							<span className="hidden sm:inline">Sign In</span>
						</button>
					</Link>
				)}
			</div>
		</header>
	)
}
