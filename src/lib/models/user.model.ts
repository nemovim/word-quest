import mongoose from 'mongoose';

import { MAX_LEVEL, MIN_LEVEL, STARTING_USER_LEVEL } from '$lib/shared/types/general.type';
import { LEARNING_GOALS } from '$lib/shared/types/learning-goal.type';

const userLevelHistorySchema = new mongoose.Schema(
	{
		level: { type: Number, required: true },
		recordedAt: { type: Date, required: true }
	},
	{ _id: false }
);

const userSchema = new mongoose.Schema(
	{
		_id: { type: String, required: true },
		email: { type: String, required: true },
		name: { type: String, required: true },
		ratingCount: { type: Number, min: 0 },
		currentLevel: { type: Number, required: true, default: STARTING_USER_LEVEL },
		startingLevel: { type: Number, min: MIN_LEVEL, max: MAX_LEVEL },
		learningGoal: { type: String, enum: Object.keys(LEARNING_GOALS) },
		learningResetId: String,
		rankCount: { type: Number, select: false },
		rankScope: { type: String, select: false },
		recentStudyTurns: { type: [String], default: undefined, select: false },
		learningWriteCount: { type: Number, select: false },
		levelHistory: {
			type: [userLevelHistorySchema],
			default: []
		}
	},
	{
		timestamps: true
	}
);

const UserModel = mongoose.models.User ?? mongoose.model('User', userSchema);

export default UserModel;
