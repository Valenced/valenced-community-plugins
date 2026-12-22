import { ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useState } from 'react'
import { addReview } from '../lib/api'
import { useThemeContext } from '../lib/utils'
import { useReviewDBSettings } from '../storage'

const { Button, Stack, TextInput } = Design

interface ReviewInputProps {
	userId: string
	shouldEdit?: boolean
	refetch: () => void
}

function showToast(content: string, success = false) {
	ToastActionCreators.open(`ReviewDB_Input_${success}`, {
		text: content,
		variant: success ? undefined : 'critical',
		icon: lookupGeneratedIconComponent(
			success ? 'CircleCheckIcon' : 'CircleErrorIcon',
		),
	})
}

export default function ReviewInput({
	userId,
	shouldEdit,
	refetch,
}: ReviewInputProps) {
	const { authToken, useThemedSend } = useReviewDBSettings()
	const theme = useThemeContext()
	const [reviewText, setReviewText] = useState('')
	const disableTextArea = !authToken
	const disableButton = disableTextArea || reviewText.length === 0

	return (
		<Stack spacing={8}>
			<TextInput
				isDisabled={disableTextArea}
				editable={!disableTextArea}
				focusable={!disableTextArea}
				placeholder={
					disableTextArea
						? 'You must be authenticated to add a review.'
						: `Tap to ${shouldEdit ? 'edit your' : 'add a'} review`
				}
				value={reviewText}
				onChange={value => {
					if (!disableTextArea) setReviewText(value)
				}}
			/>
			<Button
				variant="primary"
				grow
				text="Send"
				disabled={disableButton}
				style={
					useThemedSend && theme.primaryColor
						? { backgroundColor: theme.primaryColor }
						: undefined
				}
				onPress={() => {
					addReview(userId, reviewText)
						.then(res => {
							setReviewText('')
							refetch()
							showToast(res.message, true)
						})
						.catch((err: Error) => showToast(err.message))
				}}
			/>
		</Stack>
	)
}
