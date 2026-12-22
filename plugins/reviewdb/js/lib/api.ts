import { getSettings } from '../storage'
import { API_URL, BASE_URL } from './constants'
import { jsonFetch } from './utils'
import type {
	APIResponse,
	ReviewData,
	ReviewsResponse,
	ReviewVotesResponse,
} from '../def'

export const getReviews = async (userId: string): Promise<ReviewData> => {
	const token = getSettings().authToken
	const [data, votes] = await Promise.all([
		jsonFetch<ReviewsResponse>(`${API_URL}/users/${userId}/reviews`),
		token
			? jsonFetch<ReviewVotesResponse>(
					`${API_URL}/users/${userId}/reviews/votes`,
					{
						headers: { Authorization: token },
					},
				).catch(() => ({ votes: [] }))
			: Promise.resolve({ votes: [] }),
	])

	const voteByReviewId = new Map(
		(votes.votes ?? []).map(vote => [vote.reviewID, vote.isUpvote]),
	)

	return {
		reviews: data.reviews.map(review => ({
			...review,
			userVote: voteByReviewId.get(review.id) ?? null,
		})),
		reviewCount: data.reviewCount ?? 0,
	}
}

export const getAdmins = async () =>
	await jsonFetch<string[]>(`${BASE_URL}/admins`)

export const addReview = async (userId: string, comment: string) =>
	await jsonFetch(`${API_URL}/users/${userId}/reviews`, {
		method: 'PUT',
		body: JSON.stringify({
			comment,
			token: getSettings().authToken,
		}),
	})

export const deleteReview = async (userId: string, id: number) =>
	await jsonFetch(`${API_URL}/users/${userId}/reviews`, {
		method: 'DELETE',
		body: JSON.stringify({
			reviewid: id,
			token: getSettings().authToken,
		}),
	})

export const reportReview = async (id: number) =>
	await jsonFetch(`${API_URL}/reports`, {
		method: 'PUT',
		body: JSON.stringify({
			reviewid: id,
			token: getSettings().authToken,
		}),
	})

export const voteReview = async (id: number, isUpvote: boolean) =>
	await jsonFetch(`${API_URL}/reviews/${id}/vote`, {
		method: 'POST',
		body: JSON.stringify({
			isUpvote,
			token: getSettings().authToken,
		}),
		headers: { Authorization: getSettings().authToken },
	})

export const deleteReviewVote = async (id: number) =>
	await jsonFetch(`${API_URL}/reviews/${id}/vote`, {
		method: 'DELETE',
		body: JSON.stringify({
			token: getSettings().authToken,
		}),
		headers: { Authorization: getSettings().authToken },
	})

export const getCurrentUser = async () =>
	await jsonFetch(`${API_URL}/users`, {
		method: 'POST',
		body: JSON.stringify({
			token: getSettings().authToken,
		}),
	})

export type { APIResponse }
