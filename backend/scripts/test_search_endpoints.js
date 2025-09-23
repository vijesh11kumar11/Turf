const axios = require('axios');

const testSearchEndpoints = async () => {
  try {
    console.log('Testing search endpoints...');

    // Test searchVerifiedOwners
    const ownersResponse = await axios.get('http://localhost:3000/api/owners/search', {
      params: { query: 'test' },
    });
    console.log('searchVerifiedOwners response:', ownersResponse.data);

    // Test searchCommunities
    const communitiesResponse = await axios.get('http://localhost:3000/api/communities/search', {
      params: { query: 'test' },
    });
    console.log('searchCommunities response:', communitiesResponse.data);

    // Test searchUsers
    const usersResponse = await axios.get('http://localhost:3000/api/users/search', {
      params: { query: 'test' },
    });
    console.log('searchUsers response:', usersResponse.data);

    console.log('All search endpoint tests completed successfully.');
  } catch (error) {
    console.error('Error testing search endpoints:', error.response?.data || error.message);
  }
};

testSearchEndpoints();
