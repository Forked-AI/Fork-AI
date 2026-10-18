'use client'

import { JsonLd } from '@/components/json-ld'
import { motion } from 'framer-motion'
import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'

export function FAQSection() {
	const [openItems, setOpenItems] = useState<number[]>([])

	const toggleItem = (index: number) => {
		setOpenItems((prev) =>
			prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
		)
	}

	const faqs = [
		{
			question: 'What is ForkAI exactly?',
			answer:
				'ForkAI is a multi-AI platform with a branching chat UI. Instead of being trapped in a single messy thread, you can fork your conversations into branches, explore multiple ideas simultaneously, and share only the parts you want to share.',
		},
		{
			question: 'How does branching work?',
			answer:
				'Think of it like Git for conversations. At any point in a chat, you can create a branch to explore an alternative direction. You can have multiple branches, compare them side-by-side, and keep your main line of thought clean.',
		},
		{
			question: 'Can I switch between AI models?',
			answer:
				'Yes! Switch between available Mistral models on any branch using the same context. The picker reflects your plan and deployment. OpenAI is available only in enabled deployments; Claude and Gemini are not currently supported.',
		},
		{
			question: 'How does privacy-first sharing work?',
			answer:
				'Instead of sharing your entire conversation history, ForkAI lets you share a precise slice: a specific branch, selected messages, or an AI-generated summary. Collaborators see exactly what they need, nothing more.',
		},
		{
			question: 'Is ForkAI really free?',
			answer:
				'Yes! The free tier is ad-supported and includes unlimited branching and basic model access. Pro users get an ad-free experience, access to all AI models, and advanced features like export and priority access.',
		},
	]

	// Generate FAQ Schema for SEO
	const faqSchema = {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: faqs.map((faq) => ({
			'@type': 'Question',
			name: faq.question,
			acceptedAnswer: {
				'@type': 'Answer',
				text: faq.answer,
			},
		})),
	}

	return (
		<>
			<JsonLd data={faqSchema} />
			<section id="faq" className="relative overflow-hidden pb-120 pt-24">
				<div className="absolute top-1/2 -right-20 z-[-1] h-64 w-64 rounded-full bg-[#cbd5e1]/10 opacity-80 blur-3xl"></div>
				<div className="absolute top-1/2 -left-20 z-[-1] h-64 w-64 rounded-full bg-[#cbd5e1]/10 opacity-80 blur-3xl"></div>

				<div className="z-10 container mx-auto px-4">
					<motion.div
						className="flex justify-center"
						initial={{ opacity: 0, y: 20 }}
						whileInView={{ opacity: 1, y: 0 }}
						transition={{ duration: 0.6 }}
						viewport={{ once: true }}
					>
						<div className="glass border-white/20 text-[#cbd5e1] inline-flex items-center gap-2 rounded-full border px-3 py-1 uppercase shimmer">
							<span>✶</span>
							<span className="text-sm">Faqs</span>
						</div>
					</motion.div>

					<motion.h2
						className="mx-auto mt-6 max-w-xl text-center text-4xl font-medium md:text-[54px] md:leading-[60px]"
						initial={{ opacity: 0, y: 20 }}
						whileInView={{ opacity: 1, y: 0 }}
						transition={{ duration: 0.6, delay: 0.2 }}
						viewport={{ once: true }}
					>
						Questions? We&apos;ve got{' '}
						<span className="bg-gradient-to-b from-foreground via-gray-400 to-primary bg-clip-text text-transparent">
							answers
						</span>
					</motion.h2>

					<div className="mx-auto mt-12 flex max-w-xl flex-col gap-6">
						{faqs.map((faq, index) => (
							<motion.div
								key={index}
								/* Enhanced FAQ items with glass effect and hover animations */
								className="glass-hover rounded-2xl border border-white/10 shadow-xl shimmer"
								initial={{ opacity: 0, y: 20 }}
								whileInView={{ opacity: 1, y: 0 }}
								transition={{ duration: 0.5, delay: index * 0.1 }}
								viewport={{ once: true }}
								whileHover={{
									scale: 1.02,
									borderColor: 'rgba(203, 213, 225, 0.3)',
								}}
								{...(index === faqs.length - 1 && { 'data-faq': faq.question })}
							>
								<h3 className="m-0">
									<motion.button
										type="button"
										id={`faq-trigger-${index}`}
										className="flex w-full items-start justify-between p-6 text-left"
										onClick={() => toggleItem(index)}
										whileTap={{ scale: 0.98 }}
										aria-expanded={openItems.includes(index)}
										aria-controls={`faq-answer-${index}`}
									>
										<span className="font-medium pr-4">{faq.question}</span>
										<motion.span
											animate={{ rotate: openItems.includes(index) ? 180 : 0 }}
											transition={{ duration: 0.3, ease: 'easeInOut' }}
											className="shrink-0"
										>
											{openItems.includes(index) ? (
												/* Updated icon colors to silver */
												<Minus
													className="text-[#cbd5e1] flex-shrink-0 transition duration-300"
													size={24}
												/>
											) : (
												<Plus
													className="text-[#cbd5e1] flex-shrink-0 transition duration-300"
													size={24}
												/>
											)}
										</motion.span>
									</motion.button>
								</h3>
								<motion.div
									id={`faq-answer-${index}`}
									role="region"
									aria-labelledby={`faq-trigger-${index}`}
									aria-hidden={!openItems.includes(index)}
									className="grid overflow-hidden px-6 text-muted-foreground"
									initial={false}
									animate={{
										gridTemplateRows: openItems.includes(index) ? '1fr' : '0fr',
										opacity: openItems.includes(index) ? 1 : 0,
									}}
									transition={{ duration: 0.35, ease: 'easeInOut' }}
								>
									<div className="min-h-0 overflow-hidden">
										<p className="pb-6 leading-relaxed">{faq.answer}</p>
									</div>
								</motion.div>
							</motion.div>
						))}
					</div>
				</div>
			</section>
		</>
	)
}
