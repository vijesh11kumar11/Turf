import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import resolveMediaUrl from '../../../utils/media';
import PostLikeButton from '../../../screens/PostLikeButton';
import PostComments from '../../../screens/PostComments';

interface User {
  _id: string;
  userId: string;
  username: string;
  profilePhoto?: string;
}

export interface FeedPost {
  _id: string;
  imageUrl: string;
  caption?: string;
  user: User;
  likes: string[];
  isLiked: boolean;
  likesCount: number;
  createdAt: string;
}

export interface FeedPostCardProps {
  styles: any;
  item: FeedPost;
  isCommentsOpen: boolean;
  onToggleComments: () => void;
  onShare: () => void;
  onPressUser: (userId: string, username: string) => void;
  onLikeChange: (liked: boolean, likesCount: number) => void;
}

const FeedPostCard: React.FC<FeedPostCardProps> = ({
  styles,
  item,
  isCommentsOpen,
  onToggleComments,
  onShare,
  onPressUser,
  onLikeChange,
}) => {
  return (
    <View style={styles.postContainer}>
      <View style={styles.postHeader}>
        <Image
          source={{ uri: resolveMediaUrl(item.user.profilePhoto) || 'https://via.placeholder.com/40' }}
          style={styles.postAvatar}
        />
        <TouchableOpacity onPress={() => onPressUser(item.user.userId, item.user.username)}>
          <Text style={styles.postUsername}>{item.user.username}</Text>
        </TouchableOpacity>
      </View>

      <Image source={{ uri: resolveMediaUrl(item.imageUrl) }} style={styles.postImage} />

      <View style={styles.postActions}>
        <PostLikeButton
          postId={item._id}
          initialLiked={item.isLiked || false}
          initialLikesCount={item.likesCount || 0}
          onLikeChange={onLikeChange}
        />
        <TouchableOpacity style={styles.commentButton} onPress={onToggleComments}>
          <Text style={styles.commentButtonText}>💬 Comments</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.shareButton} onPress={onShare}>
          <Text style={styles.shareButtonText}>↗ Share</Text>
        </TouchableOpacity>
      </View>

      {item.caption ? (
        <View style={styles.captionContainer}>
          <Text style={styles.captionText}>
            <TouchableOpacity onPress={() => onPressUser(item.user.userId, item.user.username)}>
              <Text style={styles.captionUsername}>{item.user.username}</Text>
            </TouchableOpacity>
            <Text> {item.caption}</Text>
          </Text>
        </View>
      ) : null}

      {isCommentsOpen && <PostComments postId={item._id} />}
    </View>
  );
};

export default React.memo(FeedPostCard);
