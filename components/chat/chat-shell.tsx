'use client'

import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Menu } from 'lucide-react'
import { useIsMobile } from '@/hooks/use-mobile'
import {
	Sheet,
	SheetContent,
	SheetTitle,
	SheetDescription,
	SheetTrigger,
} from '@/components/ui/sheet'
import { RecentChatSwitcher } from './recent-chat-switcher'
import { Sidebar } from './sidebar'

export function ChatShell({ children }: { children: ReactNode }) {
	const [mobileOpen, setMobileOpen] = useState(false)
	const isMobile = useIsMobile()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const route = `${pathname}?${searchParams.toString()}`
	useEffect(() => {
		setMobileOpen(false)
	}, [route])
	return (
		<div className="flex h-dvh overflow-hidden bg-background">
			{!isMobile && (
				<div className="hidden h-full md:block">
					<Sidebar />
				</div>
			)}
			{isMobile && (
				<Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
					<SheetTrigger asChild>
						<button
							aria-label="Open navigation"
							className="absolute left-2 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar text-foreground md:hidden"
						>
							<Menu className="h-5 w-5" />
						</button>
					</SheetTrigger>
					<SheetContent
						side="left"
						className="w-[min(320px,90vw)] gap-0 overflow-y-auto p-0 [&_aside]:w-full"
					>
						<SheetTitle className="sr-only">Navigation</SheetTitle>
						<SheetDescription className="sr-only">
							Chats, history, branches, and preferences
						</SheetDescription>
						<Sidebar mobile onNavigate={() => setMobileOpen(false)} />
					</SheetContent>
				</Sheet>
			)}
			<RecentChatSwitcher />
			{children}
		</div>
	)
}
