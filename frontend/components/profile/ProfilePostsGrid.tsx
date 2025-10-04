import React from 'react';
import { View, Text, FlatList, Image, TouchableOpacity } from 'react-native';
import resolveMediaUrl from '../../utils/media';

export interface PostItem {
  _id: string;
  imageUrl: string;
  caption: string;
  likesCount?: number;
}

export interface ProfilePostsGridProps {
  styles: any;
  posts: PostItem[];
  itemSize: number;
  numColumns: number;
  onPressPost: (index: number) => void;
  onCreatePost?: () => void;
  isDesktop: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
}

const ProfilePostsGrid: React.FC<ProfilePostsGridProps> = ({
  styles,
  posts,
  itemSize,
  numColumns,
  onPressPost,
  onCreatePost,
  isDesktop,
  emptyTitle,
  emptySubtitle,
}) => {
  const renderPost = ({ item, index }: { item: PostItem; index: number }) => (
    <TouchableOpacity
      style={[styles.postItem, { width: itemSize, height: itemSize }]}
      onPress={() => onPressPost(index)}
    >
      <Image source={{ uri: resolveMediaUrl(item.imageUrl) }} style={styles.postImage} />
      <View style={styles.postOverlay}>
        <Text style={styles.likesText}>♥ {item.likesCount || 0}</Text>
      </View>
    </TouchableOpacity>
  );

  if (!posts.length) {
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyIcon}>📷</Text>
        <Text style={[styles.emptyTitle, isDesktop && styles.desktopEmptyTitle]}>{emptyTitle || 'No Posts Yet'}</Text>
        <Text style={[styles.emptySubtitle, isDesktop && styles.desktopEmptySubtitle]}>
          {emptySubtitle || 'Share your first sports moment!'}
        </Text>
        {onCreatePost && (
          <TouchableOpacity style={styles.emptyButton} onPress={onCreatePost}>
            <Text style={styles.emptyButtonText}>Create Post</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <FlatList
      data={posts}
      renderItem={renderPost}
      keyExtractor={(item) => item._id}
      numColumns={numColumns}
      scrollEnabled={false}
      contentContainerStyle={styles.postsGrid}
    />
  );
};

export default React.memo(ProfilePostsGrid);
